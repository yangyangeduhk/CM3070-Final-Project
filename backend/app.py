# backend/app.py

# Database setup and schema creation
# API endpoints for health checks, data import, analysis
# File upload/download functionality
# CORS configuration
# Path configuration for data directories

from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
import sqlite3
import pandas as pd
import os
from io import BytesIO
from datetime import datetime
from pathlib import Path

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": ["http://localhost:3000", "http://127.0.0.1:3000"]}})

# ============================================================================
# PATH CONFIGURATION
# ============================================================================
BACKEND_DIR = Path(__file__).parent.absolute()
ROOT_DIR = BACKEND_DIR.parent
DB_PATH = ROOT_DIR / 'data_layer' / 'database.db'  # Changed to database.db
UPLOAD_FOLDER = ROOT_DIR / 'data_layer' / 'uploads'
DOWNLOAD_FOLDER = ROOT_DIR / 'data_layer' / 'downloads'

os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(DOWNLOAD_FOLDER, exist_ok=True)

ALLOWED_EXTENSIONS = {'xlsx', 'xls'}

# ============================================================================
# DATABASE SETUP
# ============================================================================
def setup_database():
    """Initialize database with complete schema from schema.sql"""
    try:
        # Create data directories
        data_dirs = [UPLOAD_FOLDER, DOWNLOAD_FOLDER, ROOT_DIR / 'data_layer' / 'cache']
        for directory in data_dirs:
            os.makedirs(directory, exist_ok=True)
        
        # Check if database exists and has tables
        if os.path.exists(DB_PATH):
            conn = sqlite3.connect(DB_PATH)
            cursor = conn.cursor()
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
            tables = cursor.fetchall()
            conn.close()
            
            if tables:
                print(f"✓ Database exists with {len(tables)} tables")
                return
        
        # Create new database with complete schema
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        
        # Complete schema from schema.sql
        schema = """
        -- Articles table
        CREATE TABLE IF NOT EXISTS articles (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            authors TEXT,
            year INTEGER,
            journal TEXT,
            doi TEXT,
            key_words TEXT,
            abstract TEXT,
            full_text TEXT,
            citation_count INTEGER DEFAULT 0,
            upload_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        -- Terms table
        CREATE TABLE IF NOT EXISTS terms (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            term TEXT UNIQUE NOT NULL,
            term_frequency INTEGER DEFAULT 0,
            tfidf_score REAL DEFAULT 0.0,
            group_name TEXT,
            sub_group TEXT,
            tag TEXT,
            category TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        -- Create indexes for better query performance
        CREATE INDEX IF NOT EXISTS idx_terms_frequency ON terms(term_frequency DESC);
        CREATE INDEX IF NOT EXISTS idx_terms_tfidf ON terms(tfidf_score DESC);
        CREATE INDEX IF NOT EXISTS idx_terms_group ON terms(group_name);
        CREATE INDEX IF NOT EXISTS idx_terms_sub_group ON terms(sub_group);
        CREATE INDEX IF NOT EXISTS idx_terms_tag ON terms(tag);
        CREATE INDEX IF NOT EXISTS idx_terms_category ON terms(category);

        -- Co-occurrences table
        CREATE TABLE IF NOT EXISTS co_occurrences (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            term1_id INTEGER NOT NULL,
            term2_id INTEGER NOT NULL,
            article_id INTEGER NOT NULL,
            sentence_context TEXT,
            paragraph_context TEXT,
            frequency INTEGER DEFAULT 1,
            strength REAL DEFAULT 0.0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (term1_id) REFERENCES terms(id),
            FOREIGN KEY (term2_id) REFERENCES terms(id),
            FOREIGN KEY (article_id) REFERENCES articles(id),
            UNIQUE(term1_id, term2_id, article_id)
        );

        -- Create indexes for performance
        CREATE INDEX IF NOT EXISTS idx_co_occurrences_terms ON co_occurrences(term1_id, term2_id);
        CREATE INDEX IF NOT EXISTS idx_co_occurrences_article ON co_occurrences(article_id);
        CREATE INDEX IF NOT EXISTS idx_articles_year ON articles(year);
        """
        
        cursor.executescript(schema)
        conn.commit()
        conn.close()
        
        print(f"✅ Database created at: {DB_PATH}")
        
    except Exception as e:
        print(f"⚠️ Database setup warning: {e}")

# Initialize database on startup
setup_database()

# ============================================================================
# UTILITY FUNCTIONS
# ============================================================================
def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

def get_db_connection():
    return sqlite3.connect(DB_PATH)

# ============================================================================
# HEALTH & INFO ENDPOINTS
# ============================================================================
@app.route('/api/health', methods=['GET'])
def health_check():
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
            tables = [row[0] for row in cursor.fetchall()]
            
            table_counts = {}
            for table in tables:
                cursor.execute(f"SELECT COUNT(*) FROM {table}")
                table_counts[table] = cursor.fetchone()[0]
        
        return jsonify({
            'status': 'healthy',
            'database': 'connected',
            'tables': tables,
            'table_counts': table_counts,
            'supported_formats': list(ALLOWED_EXTENSIONS)
        })
    except Exception as e:
        return jsonify({'status': 'healthy', 'database': 'error', 'message': str(e)})

@app.route('/api/tables', methods=['GET'])
def get_tables():
    try:
        if not os.path.exists(DB_PATH):
            return jsonify({'tables': []})
        
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
            tables = []
            
            for (table_name,) in cursor.fetchall():
                cursor.execute(f"SELECT COUNT(*) FROM {table_name}")
                row_count = cursor.fetchone()[0]
                cursor.execute(f"PRAGMA table_info({table_name})")
                columns = [col[1] for col in cursor.fetchall()]
                
                tables.append({
                    'name': table_name,
                    'row_count': row_count,
                    'columns': columns
                })
            
            return jsonify({'tables': tables})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/data/<table_name>', methods=['GET'])
def get_table_data(table_name):
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(f"SELECT * FROM {table_name} ORDER BY id DESC LIMIT 1000")
            rows = cursor.fetchall()
            columns = [desc[0] for desc in cursor.description]
            data = [dict(zip(columns, row)) for row in rows]
            
            cursor.execute(f"SELECT COUNT(*) FROM {table_name}")
            total = cursor.fetchone()[0]
            
            return jsonify({
                'table': table_name,
                'total_rows': total,
                'rows_returned': len(data),
                'columns': columns,
                'data': data
            })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ============================================================================
# DELETE ENDPOINTS
# ============================================================================
@app.route('/api/data/clear-all', methods=['DELETE'])
def clear_all_tables():
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
            tables = [row[0] for row in cursor.fetchall()]
            
            if not tables:
                return jsonify({'success': True, 'message': 'No tables found'})
            
            deleted_counts = {}
            for table in tables:
                cursor.execute(f"DELETE FROM {table}")
                deleted_counts[table] = cursor.rowcount
            
            cursor.execute("DELETE FROM sqlite_sequence")
            conn.commit()
            
            return jsonify({
                'success': True,
                'message': f'Cleared {len(tables)} tables',
                'records_deleted': deleted_counts,
                'total_deleted': sum(deleted_counts.values())
            })
    except Exception as e:
        return jsonify({'error': str(e), 'success': False}), 500

@app.route('/api/data/clear/<table_name>', methods=['DELETE'])
def clear_table(table_name):
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name=?", (table_name,))
            if not cursor.fetchone():
                return jsonify({'error': f'Table {table_name} not found'}), 404
            
            cursor.execute(f"DELETE FROM {table_name}")
            deleted = cursor.rowcount
            cursor.execute("DELETE FROM sqlite_sequence WHERE name=?", (table_name,))
            conn.commit()
            
            return jsonify({
                'success': True,
                'message': f'Deleted {deleted} records from {table_name}',
                'records_deleted': deleted
            })
    except Exception as e:
        return jsonify({'error': str(e), 'success': False}), 500

# ============================================================================
# TEMPLATE ENDPOINTS
# ============================================================================
TEMPLATES = {
    'articles': {
        'columns': ['title', 'authors', 'year', 'journal', 'doi', 'key_words', 'abstract', 'full_text', 'citation_count'],
        'sample_data': [{
            'title': 'Sample Article Title',
            'authors': 'Author, A.; Author, B.',
            'year': 2024,
            'journal': 'Sample Journal',
            'doi': '10.1234/sample',
            'key_words': 'keyword1; keyword2',
            'abstract': 'Sample abstract text...',
            'full_text': 'Sample full text...',
            'citation_count': 0
        }]
    },
    'terms': {
        'columns': ['term', 'term_frequency', 'tfidf_score', 'group_name', 'sub_group', 'tag', 'category'],
        'sample_data': [{
            'term': 'neuroplasticity',
            'term_frequency': 42,
            'tfidf_score': 0.85,
            'group_name': 'Neuroscience',
            'sub_group': 'Brain',
            'tag': 'plasticity',
            'category': 'Cognition'
        }]
    }
}

@app.route('/api/template/<table_name>', methods=['GET'])
def get_template(table_name):
    template = TEMPLATES.get(table_name)
    if template:
        return jsonify(template)
    return jsonify({'columns': [], 'sample_data': []})

@app.route('/api/template/download/<table_name>', methods=['GET'])
def download_template(table_name):
    if table_name not in TEMPLATES:
        return jsonify({'error': 'Template not found'}), 404
    
    df = pd.DataFrame(TEMPLATES[table_name]['sample_data'])
    output = BytesIO()
    with pd.ExcelWriter(output, engine='openpyxl') as writer:
        df.to_excel(writer, sheet_name='Data', index=False)
    
    output.seek(0)
    return send_file(
        output,
        as_attachment=True,
        download_name=f'{table_name}_template.xlsx',
        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    )

# ============================================================================
# IMPORT ENDPOINT
# ============================================================================
@app.route('/api/import/excel', methods=['POST'])
def import_excel():
    try:
        if 'file' not in request.files:
            return jsonify({'error': 'No file uploaded'}), 400
        
        file = request.files['file']
        table_name = request.form.get('table_name', 'articles')
        
        if not file.filename or not allowed_file(file.filename):
            return jsonify({'error': 'Invalid file type. Use .xlsx or .xls'}), 400
        
        # Read Excel
        df = pd.read_excel(BytesIO(file.read()))
        
        # Column mapping for terms table
        if table_name == 'terms':
            column_mapping = {
                'Term': 'term',
                'TF': 'term_frequency',
                'TF-IDF': 'tfidf_score',
                'Group': 'group_name',
                'Sub_group': 'sub_group',
                'Tag': 'tag',
                'Category': 'category'
            }
            df.rename(columns=column_mapping, inplace=True)
        
        # Import to database
        with get_db_connection() as conn:
            # Check if table exists and has columns
            cursor = conn.cursor()
            cursor.execute(f"PRAGMA table_info({table_name})")
            existing_cols = [col[1] for col in cursor.fetchall()]
            
            if not existing_cols:
                # Create table dynamically if it doesn't exist
                col_defs = []
                for col in df.columns:
                    dtype = 'INTEGER' if df[col].dtype in ['int64'] else 'REAL' if df[col].dtype == 'float64' else 'TEXT'
                    col_defs.append(f'"{col}" {dtype}')
                cursor.execute(f'CREATE TABLE {table_name} (id INTEGER PRIMARY KEY AUTOINCREMENT, {", ".join(col_defs)})')
                conn.commit()
                existing_cols = [col for col in df.columns] + ['id']
            
            # Keep only columns that exist in table
            df = df[[col for col in df.columns if col in existing_cols]] if existing_cols else df
            
            # Insert data
            df.to_sql(table_name, conn, if_exists='append', index=False)
            
            # Get preview
            cursor.execute(f"SELECT * FROM {table_name} ORDER BY id DESC LIMIT 3")
            rows = cursor.fetchall()
            columns = [desc[0] for desc in cursor.description]
            preview = [dict(zip(columns, row)) for row in rows]
            
            cursor.execute(f"SELECT COUNT(*) FROM {table_name}")
            total = cursor.fetchone()[0]
        
        return jsonify({
            'success': True,
            'message': f'Imported {len(df)} rows to {table_name}',
            'total_rows': total,
            'columns': list(df.columns),
            'preview': preview
        })
        
    except Exception as e:
        return jsonify({'error': str(e), 'success': False}), 500

# ============================================================================
# ANALYSIS ENDPOINTS
# ============================================================================
@app.route('/api/analyze/abstracts', methods=['POST'])
def analyze_abstracts():
    """Analyze abstracts and generate term analysis"""
    try:
        # Check for abstracts
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT COUNT(*) FROM articles WHERE abstract IS NOT NULL AND abstract != ''")
            abstract_count = cursor.fetchone()[0]
        
        if abstract_count == 0:
            return jsonify({'error': 'No abstracts found', 'success': False}), 400
        
        # Generate analysis
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        output_filename = f'abstract_analysis_{timestamp}.xlsx'
        output_path = DOWNLOAD_FOLDER / output_filename
        
        try:
            from nlp_analysis import analyze_and_save
            summary, error = analyze_and_save(str(DB_PATH), str(output_path))
            
            if error:
                return jsonify({'error': error, 'success': False}), 500
            
            return jsonify({
                'success': True,
                'message': f'Analyzed {abstract_count} abstracts',
                'summary': {
                    'total_terms': summary['total_terms'],
                    'total_frequency': summary['total_frequency'],
                    'output_file': output_filename,
                    'download_url': f'/api/download/{output_filename}'
                },
                'top_terms': summary['top_terms'][:10]
            })
            
        except ImportError:
            return jsonify({'error': 'NLP module not available', 'success': False}), 500
            
    except Exception as e:
        return jsonify({'error': str(e), 'success': False}), 500

@app.route('/api/analyze/keywords', methods=['POST'])
def analyze_keywords():
    """Analyze keywords and generate analysis"""
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("PRAGMA table_info(articles)")
            columns = [col[1] for col in cursor.fetchall()]
            
            keyword_col = next((col for col in ['key_words', 'keywords'] if col in columns), None)
            if not keyword_col:
                return jsonify({'error': 'No keywords column found', 'success': False}), 400
            
            cursor.execute(f"SELECT COUNT(*) FROM articles WHERE {keyword_col} IS NOT NULL AND {keyword_col} != ''")
            keyword_count = cursor.fetchone()[0]
        
        if keyword_count == 0:
            return jsonify({'error': 'No keywords found', 'success': False}), 400
        
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        output_filename = f'keyword_analysis_{timestamp}.xlsx'
        output_path = DOWNLOAD_FOLDER / output_filename
        
        try:
            from nlp_analysis import analyze_keywords_and_save
            summary, error = analyze_keywords_and_save(str(DB_PATH), str(output_path))
            
            if error:
                return jsonify({'error': error, 'success': False}), 500
            
            return jsonify({
                'success': True,
                'message': f'Analyzed {keyword_count} articles with keywords',
                'summary': {
                    'total_terms': summary['total_terms'],
                    'total_frequency': summary['total_frequency'],
                    'output_file': output_filename,
                    'download_url': f'/api/download/{output_filename}'
                },
                'top_terms': summary['top_terms'][:10]
            })
            
        except ImportError:
            return jsonify({'error': 'NLP module not available', 'success': False}), 500
            
    except Exception as e:
        return jsonify({'error': str(e), 'success': False}), 500

@app.route('/api/analyze/co-occurrences', methods=['POST'])
def analyze_co_occurrences():
    """Analyze term co-occurrences in full text"""
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            
            # Check prerequisites
            cursor.execute("SELECT COUNT(*) FROM terms")
            term_count = cursor.fetchone()[0]
            
            cursor.execute("SELECT COUNT(*) FROM articles WHERE full_text IS NOT NULL AND full_text != ''")
            article_count = cursor.fetchone()[0]
            
            if term_count == 0:
                return jsonify({'error': 'No terms found. Run term analysis first.', 'success': False}), 400
            
            if article_count == 0:
                return jsonify({'error': 'No articles with full text found', 'success': False}), 400
        
        try:
            from nlp_analysis import analyze_co_occurrences_and_save
            results, error = analyze_co_occurrences_and_save(str(DB_PATH))
            
            if error:
                return jsonify({'error': error, 'success': False}), 500
            
            return jsonify({
                'success': True,
                'message': 'Co-occurrence analysis complete',
                'co_occurrence_results': results
            })
            
        except ImportError:
            return jsonify({'error': 'NLP module not available', 'success': False}), 500
            
    except Exception as e:
        return jsonify({'error': str(e), 'success': False}), 500

# ============================================================================
# CO-OCCURRENCE MATRIX ENDPOINT
# ============================================================================
@app.route('/api/analyze/co-occurrence-matrix', methods=['POST'])
def co_occurrence_matrix():
    """Generate co-occurrence matrix for selected groups"""
    data = request.get_json()
    x_group = data.get('xGroup')
    x_subgroup = data.get('xSubGroup')
    y_group = data.get('yGroup')
    y_subgroup = data.get('ySubGroup')
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            
            # Get terms for rows
            row_query = "SELECT term FROM terms WHERE group_name = ?"
            row_params = [x_group]
            if x_subgroup:
                row_query += " AND sub_group = ?"
                row_params.append(x_subgroup)
            
            cursor.execute(row_query, row_params)
            row_terms = sorted(set(t[0] for t in cursor.fetchall()))
            
            # Get terms for columns
            col_query = "SELECT term FROM terms WHERE group_name = ?"
            col_params = [y_group]
            if y_subgroup:
                col_query += " AND sub_group = ?"
                col_params.append(y_subgroup)
            
            cursor.execute(col_query, col_params)
            col_terms = sorted(set(t[0] for t in cursor.fetchall()))
            
            if not row_terms or not col_terms:
                return jsonify({'error': 'No terms found for selected groups', 'success': False}), 404
            
            # Get co-occurrence data with article details
            all_terms = list(set(row_terms + col_terms))
            
            # Initialize matrix
            matrix = [[0] * len(col_terms) for _ in range(len(row_terms))]
            co_occurrences = []
            article_details = {}  # 👈 NEW: Store article details
            
            if all_terms:
                placeholders = ','.join(['?'] * len(all_terms))
                
                # MODIFIED QUERY: Include article details
                query = f"""
                    SELECT 
                        t1.term as term1, 
                        t2.term as term2, 
                        c.frequency,
                        a.id as article_id,
                        a.title,
                        a.authors,
                        a.year,
                        a.journal,
                        c.sentence_context
                    FROM co_occurrences c
                    JOIN terms t1 ON c.term1_id = t1.id
                    JOIN terms t2 ON c.term2_id = t2.id
                    JOIN articles a ON c.article_id = a.id
                    WHERE t1.term IN ({placeholders}) AND t2.term IN ({placeholders})
                    ORDER BY t1.term, t2.term
                """
                cursor.execute(query, all_terms + all_terms)
                
                results = cursor.fetchall()
                
                # Process results
                for row in results:
                    term1, term2, freq, article_id, title, authors, year, journal, context = row
                    
                    # Update matrix – add frequencies instead of overwriting so counts accumulate
                    # also account for term order; results may come back in either orientation
                    if term1 in row_terms and term2 in col_terms:
                        row_idx = row_terms.index(term1)
                        col_idx = col_terms.index(term2)
                        matrix[row_idx][col_idx] += freq
                    elif term1 in col_terms and term2 in row_terms:
                        # swapped orientation, put freq in flipped cell
                        row_idx = row_terms.index(term2)
                        col_idx = col_terms.index(term1)
                        matrix[row_idx][col_idx] += freq
                    
                    # Store co-occurrence summary (sum frequencies per pair)
                    pair_key = f"{term1}|{term2}"
                    existing = next((c for c in co_occurrences if c['term1'] == term1 and c['term2'] == term2), None)
                    if existing:
                        existing['frequency'] += freq
                    else:
                        co_occurrences.append({
                            'term1': term1,
                            'term2': term2,
                            'frequency': freq
                        })
                    
                    # 👇 NEW: Store article details for each pair
                    article_key = f"{term1}|{term2}"
                    if article_key not in article_details:
                        article_details[article_key] = []
                    
                    article_details[article_key].append({
                        'id': article_id,
                        'title': title,
                        'authors': authors,
                        'year': year,
                        'journal': journal,
                        'context': context or "No context available"
                    })
        
        return jsonify({
            'success': True,
            'data': {
                'row_terms': row_terms,
                'col_terms': col_terms,
                'matrix': matrix,
                'co_occurrences': co_occurrences[:100],
                'article_details': article_details  # 👈 ADD this!
            }
        })
        
    except Exception as e:
        return jsonify({'error': str(e), 'success': False}), 500

# ============================================================================
# SANKEY DIAGRAM ENDPOINT
# ============================================================================
@app.route('/api/analyze/sankey-data', methods=['POST'])
def sankey_data():
    """Generate Sankey diagram data for three stages"""
    data = request.get_json()
    groups = data.get('groups', [])
    group_by = data.get('groupBy', ['sub_group'] * 3)
    
    if len(groups) < 3:
        return jsonify({'error': '3 groups required', 'success': False}), 400
    
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            
            nodes = []
            node_to_idx = {}
            node_stage = []
            stage_terms = {}
            
            # Build nodes for each stage
            for stage, (group, method) in enumerate(zip(groups, group_by)):
                query = f"""
                    SELECT {method}, term 
                    FROM terms 
                    WHERE group_name = ? AND {method} IS NOT NULL AND {method} != ''
                    ORDER BY {method}, term
                """
                cursor.execute(query, (group,))
                
                grouped = {}
                for grouping, term in cursor.fetchall():
                    grouping = grouping.strip()
                    if grouping not in grouped:
                        grouped[grouping] = []
                    grouped[grouping].append(term)
                
                stage_terms[f'stage_{stage}'] = grouped
                
                for grouping, terms in grouped.items():
                    if grouping not in node_to_idx:
                        node_to_idx[grouping] = len(nodes)
                        nodes.append({
                            'label': grouping,
                            'group': group,
                            'stage': stage,
                            'terms': terms
                        })
                        node_stage.append(stage)
            
            # Build links between stages
            sources, targets, values = [], [], []
            
            for link_stage in range(2):
                stage1 = stage_terms.get(f'stage_{link_stage}', {})
                stage2 = stage_terms.get(f'stage_{link_stage + 1}', {})
                
                for group1, terms1 in stage1.items():
                    for group2, terms2 in stage2.items():
                        if not terms1 or not terms2:
                            continue
                        
                        # Query co-occurrences
                        p1 = ','.join(['?'] * len(terms1))
                        p2 = ','.join(['?'] * len(terms2))
                        
                        query = f"""
                            SELECT SUM(c.frequency)
                            FROM co_occurrences c
                            JOIN terms t1 ON c.term1_id = t1.id
                            JOIN terms t2 ON c.term2_id = t2.id
                            WHERE (t1.term IN ({p1}) AND t2.term IN ({p2}))
                               OR (t1.term IN ({p2}) AND t2.term IN ({p1}))
                        """
                        params = terms1 + terms2 + terms2 + terms1
                        cursor.execute(query, params)
                        result = cursor.fetchone()
                        
                        if result and result[0]:
                            sources.append(node_to_idx.get(group1, 0))
                            targets.append(node_to_idx.get(group2, 0))
                            values.append(result[0])
        
        return jsonify({
            'success': True,
            'data': {
                'nodes': {
                    'label': [n['label'] for n in nodes],
                    'stage': node_stage
                },
                'links': {
                    'source': sources,
                    'target': targets,
                    'value': values
                },
                'stages': groups,
                'stageGroupBy': group_by
            }
        })
        
    except Exception as e:
        return jsonify({'error': str(e), 'success': False}), 500

# ============================================================================
# DOWNLOAD ENDPOINT
# ============================================================================
@app.route('/api/download/<filename>', methods=['GET'])
def download_file(filename):
    filepath = DOWNLOAD_FOLDER / filename
    if not filepath.exists():
        return jsonify({'error': 'File not found'}), 404
    
    return send_file(
        filepath,
        as_attachment=True,
        download_name=filename,
        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    )

# ============================================================================
# MAIN
# ============================================================================
if __name__ == '__main__':
    print("=" * 50)
    print("NeuroHarmony Backend Server")
    print("=" * 50)
    print(f"📁 Database: {DB_PATH}")
    print(f"📁 Downloads: {DOWNLOAD_FOLDER}")
    print(f"📁 Uploads: {UPLOAD_FOLDER}")
    print("\nAPI Endpoints:")
    print("  ├─ GET    /api/health")
    print("  ├─ GET    /api/tables")
    print("  ├─ GET    /api/data/<table>")
    print("  ├─ DELETE /api/data/clear-all")
    print("  ├─ DELETE /api/data/clear/<table>")
    print("  ├─ GET    /api/template/<name>")
    print("  ├─ GET    /api/template/download/<name>")
    print("  ├─ POST   /api/import/excel")
    print("  ├─ POST   /api/analyze/abstracts")
    print("  ├─ POST   /api/analyze/keywords")
    print("  ├─ POST   /api/analyze/co-occurrences")
    print("  ├─ POST   /api/analyze/co-occurrence-matrix")
    print("  ├─ POST   /api/analyze/sankey-data")
    print("  └─ GET    /api/download/<filename>")
    print("\n🚀 Starting server on http://localhost:5001")
    print("=" * 50)
    
    app.run(debug=True, port=5001, host='0.0.0.0')