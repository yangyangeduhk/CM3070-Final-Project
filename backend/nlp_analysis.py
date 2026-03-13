import sqlite3
import pandas as pd
import os
from collections import Counter, defaultdict
import nltk
from nltk.tokenize import word_tokenize, sent_tokenize
from nltk.tag import pos_tag
from nltk.corpus import stopwords
from sklearn.feature_extraction.text import TfidfVectorizer
import re
from itertools import combinations
from datetime import datetime

# ============================================================================
# NLTK SETUP - SILENT MODE
# ============================================================================

def ensure_nltk_resources():
    """Ensure required NLTK resources are available"""
    resources = ['punkt', 'averaged_perceptron_tagger', 'stopwords']
    all_available = True
    
    for resource in resources:
        try:
            if resource == 'punkt':
                nltk.data.find('tokenizers/punkt')
            elif resource == 'averaged_perceptron_tagger':
                nltk.data.find('taggers/averaged_perceptron_tagger')
            elif resource == 'stopwords':
                nltk.data.find('corpora/stopwords')
        except LookupError:
            try:
                nltk.download(resource, quiet=True)
            except:
                all_available = False
    
    return all_available

# Initialize NLTK (silent)
NLTK_AVAILABLE = ensure_nltk_resources()

# ============================================================================
# UTILITY FUNCTIONS
#============================================================================

def extract_sentences(text):
    """Extract sentences from text with fallback"""
    if not text or pd.isna(text):
        return []
    
    text_str = str(text).strip()
    if not text_str:
        return []
    
    try:
        if NLTK_AVAILABLE:
            sentences = sent_tokenize(text_str)
            return [s.strip() for s in sentences if len(s.strip()) > 10]
    except:
        pass
    
    # Simple fallback
    sentences = re.split(r'[.!?]+', text_str)
    return [s.strip() for s in sentences if len(s.strip()) > 10]

def extract_terms_from_sentence(sentence, term_list):
    """Find terms from term_list that appear in sentence"""
    if not sentence or not term_list:
        return []
    
    sentence_lower = sentence.lower()
    found = []
    
    for term in term_list:
        if re.search(r'\b' + re.escape(term.lower()) + r'\b', sentence_lower):
            found.append(term)
    
    return found

def get_sentence_context(sentence, term1, term2, window=50):
    """Get context around co-occurring terms"""
    if not sentence:
        return ""
    
    sentence_lower = sentence.lower()
    t1_pos = sentence_lower.find(term1.lower())
    t2_pos = sentence_lower.find(term2.lower())
    
    if t1_pos == -1 or t2_pos == -1:
        return sentence[:200]
    
    start = max(0, min(t1_pos, t2_pos) - window)
    end = min(len(sentence), max(t1_pos, t2_pos) + len(max(term1, term2, key=len)) + window)
    
    context = sentence[start:end]
    if start > 0:
        context = "..." + context
    if end < len(sentence):
        context = context + "..."
    
    return context

# ============================================================================
# TEXT EXTRACTION FUNCTIONS
# ============================================================================

def extract_nouns(text):
    """Extract nouns from text with fallback"""
    if not text or pd.isna(text):
        return []
    
    text_str = str(text).lower().strip()
    if not text_str:
        return []
    
    # Try NLTK approach if available
    if NLTK_AVAILABLE:
        try:
            tokens = word_tokenize(text_str)
            tagged = pos_tag(tokens)
            
            try:
                stop_words = set(stopwords.words('english'))
            except:
                stop_words = {'the', 'a', 'an', 'and', 'or', 'in', 'on', 'at', 'to', 'for', 
                             'of', 'with', 'by', 'from', 'is', 'was', 'were', 'be', 'been'}
            
            nouns = []
            for word, tag in tagged:
                if tag.startswith('NN') and len(word) > 2 and word not in stop_words:
                    nouns.append(word)
            
            if nouns:
                return nouns
        except:
            pass
    
    # Fallback: extract words longer than 3 chars
    words = re.findall(r'\b[a-z]{4,}\b', text_str)
    stop = {'with', 'from', 'that', 'this', 'these', 'those', 'which', 'what',
            'when', 'where', 'why', 'how', 'their', 'there', 'they', 'them',
            'then', 'than', 'about', 'above', 'after', 'again', 'against',
            'all', 'any', 'because', 'been', 'before', 'being', 'below',
            'between', 'both', 'could', 'did', 'does', 'doing', 'down',
            'during', 'each', 'few', 'further', 'here', 'more', 'most',
            'myself', 'once', 'only', 'other', 'our', 'out', 'over', 'own',
            'same', 'she', 'should', 'some', 'such', 'through', 'too',
            'under', 'until', 'very', 'will', 'would'}
    
    return [w for w in words if w not in stop]

def extract_keywords(text):
    """Extract keywords from key_words column"""
    if not text or pd.isna(text):
        return []
    
    text_str = str(text).strip()
    if not text_str:
        return []
    
    # Try delimiter-based splitting first
    for delim in [',', ';', '|', '/']:
        if delim in text_str:
            keywords = [kw.strip().lower().strip('.,;:"\'[](){}') 
                       for kw in text_str.split(delim)]
            return [kw for kw in keywords if len(kw) > 1 and not kw.isdigit()]
    
    # Fallback: space splitting
    keywords = [kw.strip().lower().strip('.,;:"\'[](){}') 
               for kw in text_str.split()]
    return [kw for kw in keywords if len(kw) > 1 and not kw.isdigit()]

# ============================================================================
# ANALYSIS FUNCTIONS
# ============================================================================

def analyze_abstracts(db_path):
    """Extract nouns from abstracts and compute frequencies"""
    conn = sqlite3.connect(db_path)
    df = pd.read_sql_query(
        "SELECT id, abstract FROM articles WHERE abstract IS NOT NULL AND abstract != ''", 
        conn
    )
    conn.close()
    
    if df.empty:
        raise ValueError("No abstracts found")
    
    df['nouns'] = df['abstract'].apply(extract_nouns)
    df = df[df['nouns'].apply(len) > 0]
    
    if df.empty:
        raise ValueError("No nouns extracted")
    
    # Count frequencies
    all_nouns = [noun for nouns in df['nouns'] for noun in nouns]
    freq = Counter(all_nouns)
    
    # Calculate TF-IDF
    docs = [' '.join(nouns) for nouns in df['nouns']]
    
    try:
        vectorizer = TfidfVectorizer()
        tfidf_matrix = vectorizer.fit_transform(docs)
        feature_names = vectorizer.get_feature_names_out()
        avg_tfidf = pd.DataFrame(tfidf_matrix.toarray(), columns=feature_names).mean()
        
        results = [{
            'Term': term,
            'TF': freq.get(term, 0),
            'TF_IDF': round(float(avg_tfidf[term]), 4),
            'Group': '', 'Sub_group': '', 'Tag': '', 'Category': ''
        } for term in feature_names if freq.get(term, 0) > 0]
        
        results.sort(key=lambda x: x['TF'], reverse=True)
        return results
    except:
        # Return frequency only if TF-IDF fails
        return [{
            'Term': term,
            'TF': count,
            'TF_IDF': 0.0,
            'Group': '', 'Sub_group': '', 'Tag': '', 'Category': ''
        } for term, count in freq.most_common()]

def analyze_keywords(db_path):
    """Analyze keywords from articles"""
    conn = sqlite3.connect(db_path)
    
    # Find keywords column
    cursor = conn.cursor()
    cursor.execute("PRAGMA table_info(articles)")
    cols = [c[1] for c in cursor.fetchall()]
    kw_col = next((c for c in ['key_words', 'keywords'] if c in cols), None)
    
    if not kw_col:
        conn.close()
        raise ValueError("No keywords column found")
    
    df = pd.read_sql_query(
        f"SELECT id, {kw_col} FROM articles WHERE {kw_col} IS NOT NULL AND {kw_col} != ''",
        conn
    )
    conn.close()
    
    if df.empty:
        raise ValueError("No keywords found")
    
    df['kw'] = df[kw_col].apply(extract_keywords)
    df = df[df['kw'].apply(len) > 0]
    
    if df.empty:
        raise ValueError("No keywords extracted")
    
    all_kw = [kw for kws in df['kw'] for kw in kws]
    freq = Counter(all_kw)
    
    # TF-IDF calculation
    docs = [' '.join(kws) for kws in df['kw']]
    
    try:
        vectorizer = TfidfVectorizer()
        tfidf_matrix = vectorizer.fit_transform(docs)
        feature_names = vectorizer.get_feature_names_out()
        avg_tfidf = pd.DataFrame(tfidf_matrix.toarray(), columns=feature_names).mean()
        
        results = [{
            'Term': term,
            'TF': freq.get(term, 0),
            'TF_IDF': round(float(avg_tfidf[term]), 4),
            'Group': '', 'Sub_group': '', 'Tag': '', 'Category': ''
        } for term in feature_names if freq.get(term, 0) > 0]
        
        results.sort(key=lambda x: x['TF'], reverse=True)
        return results
    except:
        return [{
            'Term': term,
            'TF': count,
            'TF_IDF': 0.0,
            'Group': '', 'Sub_group': '', 'Tag': '', 'Category': ''
        } for term, count in freq.most_common()]

def analyze_co_occurrences(db_path):
    """Analyze term co-occurrences in full text"""
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    # Get terms
    cursor.execute("SELECT id, term FROM terms")
    terms = cursor.fetchall()
    if not terms:
        conn.close()
        raise ValueError("No terms found")
    
    term_to_id = {t: i for i, t in terms}
    term_list = list(term_to_id.keys())
    
    # Get articles with text
    cursor.execute("""
        SELECT id, full_text, abstract FROM articles 
        WHERE full_text IS NOT NULL AND full_text != ''
    """)
    articles = cursor.fetchall()
    
    if not articles:
        conn.close()
        raise ValueError("No articles with full text")
    
    # Clear existing co-occurrences
    cursor.execute("DELETE FROM co_occurrences")
    
    inserted = 0
    total_sentences = 0
    
    for article_id, full_text, _ in articles:
        sentences = extract_sentences(full_text)
        total_sentences += len(sentences)
        
        for sentence in sentences:
            found = extract_terms_from_sentence(sentence, term_list)
            
            if len(found) < 2:
                continue
            
            for t1, t2 in combinations(found, 2):
                if t1 > t2:
                    t1, t2 = t2, t1
                
                context = get_sentence_context(sentence, t1, t2)
                
                # insert with conflict handling so we increment rather than replace
                cursor.execute("""
                    INSERT INTO co_occurrences 
                    (term1_id, term2_id, article_id, sentence_context, frequency, strength)
                    VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT(term1_id, term2_id, article_id) DO UPDATE SET
                        frequency = frequency + 1,
                        strength = strength + excluded.strength
                """, (
                    term_to_id[t1], term_to_id[t2], article_id, context, 1,
                    1.0 / max(total_sentences, 1)
                ))
                inserted += 1
    
    conn.commit()
    
    cursor.execute("SELECT COUNT(*) FROM co_occurrences")
    final_count = cursor.fetchone()[0]
    conn.close()
    
    return {
        'total_terms': len(term_list),
        'articles_processed': len(articles),
        'sentences_processed': total_sentences,
        'co_occurrences_inserted': inserted,
        'final_count': final_count
    }

# ============================================================================
# SAVE FUNCTIONS
# ============================================================================

def save_to_excel(results, output_path):
    """Save results to Excel"""
    df = pd.DataFrame(results)
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    df.to_excel(output_path, index=False)
    return output_path

def analyze_and_save(db_path, output_path):
    """Full abstract analysis pipeline"""
    try:
        results = analyze_abstracts(db_path)
        if not results:
            return None, "No terms found"
        
        save_to_excel(results, output_path)
        
        summary = {
            'total_terms': len(results),
            'total_frequency': sum(r['TF'] for r in results),
            'top_terms': [{
                'term': r['Term'],
                'frequency': r['TF'],
                'tfidf_score': r['TF_IDF']
            } for r in results[:10]],
            'output_file': output_path
        }
        return summary, None
    except Exception as e:
        return None, str(e)

def analyze_keywords_and_save(db_path, output_path):
    """Full keyword analysis pipeline"""
    try:
        results = analyze_keywords(db_path)
        if not results:
            return None, "No keywords found"
        
        save_to_excel(results, output_path)
        
        summary = {
            'total_terms': len(results),
            'total_frequency': sum(r['TF'] for r in results),
            'top_terms': [{
                'term': r['Term'],
                'frequency': r['TF'],
                'tfidf_score': r['TF_IDF']
            } for r in results[:10]],
            'output_file': output_path,
            'source': 'keywords'
        }
        return summary, None
    except Exception as e:
        return None, str(e)

def analyze_co_occurrences_and_save(db_path):
    """Full co-occurrence analysis pipeline"""
    try:
        results = analyze_co_occurrences(db_path)
        return results, None
    except Exception as e:
        return None, str(e)

# ============================================================================
# EXPORTS
# ============================================================================

__all__ = [
    'analyze_and_save',
    'analyze_keywords_and_save',
    'analyze_co_occurrences_and_save'
]