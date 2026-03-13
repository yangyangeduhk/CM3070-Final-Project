// frontend/src/pages/HomePage.tsx
import React, { useState, useEffect } from "react";
import {
  Container,
  Typography,
  Box,
  Paper,
  Button,
  Card,
  CardContent,
  Chip,
  Alert,
  AlertTitle,
  LinearProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  SelectChangeEvent,
  Grid,
  List,
  ListItem,
  ListItemText,
  Divider,
} from "@mui/material";
import {
  Upload as UploadIcon,
  TableChart as TableIcon,
  Download as DownloadIcon,
  Info as InfoIcon,
  Delete as DeleteIcon,
  Warning as WarningIcon,
  Analytics as AnalyticsIcon,
  Description as DescriptionIcon,
  TrendingUp as TrendingUpIcon,
  Save as SaveIcon,
  Refresh as RefreshIcon,
  Tag as TagIcon,
  Category as CategoryIcon,
  Share as ShareIcon,
  BarChart as BarChartIcon,
  Add as AddIcon,
  Remove as RemoveIcon,
} from "@mui/icons-material";
import axios from "axios";
import CoOccurrenceHeatmap from "../visualizations/CoOccurrenceHeatmap";
import SankeyDiagram from "../visualizations/SankeyDiagram";

const API_URL = "/api";

interface DatabaseTable {
  name: string;
  row_count: number;
  columns: string[];
}

interface ArticleInfo {
  id: number;
  title: string;
  authors: string;
  year: number;
  journal: string;
  context: string;
}

interface SankeyNode {
  label: string[];
  color?: string[];
  stage?: number[];
}

interface SankeyLink {
  source: number[];
  target: number[];
  value: number[];
  label?: string[];
}

interface SankeyData {
  nodes: SankeyNode;
  links: SankeyLink;
  stages: string[];
  stageGroupBy?: ("sub_group" | "tag")[];
}

interface MatrixResponseData {
  row_terms: string[];
  col_terms: string[];
  matrix: number[][];
  co_occurrences: Array<{
    term1: string;
    term2: string;
    frequency: number;
    strength: number;
  }>;
  article_details?: Record<string, ArticleInfo[]>;
  all_terms?: string[];
  full_matrix?: number[][];
}

interface ApiResponse {
  tables?: DatabaseTable[] | string[];
  status?: string;
  message?: string;
  error?: string;
  success?: boolean;
  columns?: string[];
  preview?: Record<string, any>[];
  total_rows?: number;
  supported_formats?: string[];
  file_info?: {
    filename: string;
    size: number;
    rows_imported: number;
    file_type: string;
  };
  summary?: {
    total_terms: number;
    total_frequency: number;
    output_file: string;
    download_url: string;
    article_count?: number;
    source?: string;
  };
  top_terms?: Array<{ term: string; frequency: number; tfidf_score: number }>;
  table?: string;
  data?: Record<string, any>[] | MatrixResponseData | SankeyData;
  table_data?: Record<string, any>[];
  rows_returned?: number;
  row_count?: number;
  co_occurrence_results?: {
    total_terms: number;
    articles_processed: number;
    sentences_processed: number;
    co_occurrences_inserted: number;
    final_count: number;
  };
  matrix_data?: MatrixResponseData;
  sankey_data?: SankeyData;
}

interface AnalysisResult {
  success: boolean;
  message: string;
  summary: {
    total_terms: number;
    total_frequency: number;
    output_file: string;
    download_url: string;
    article_count?: number;
    source?: string;
  };
  top_terms: Array<{ term: string; frequency: number; tfidf_score: number }>;
  file_info: {
    filename: string;
    size: number;
    terms_analyzed: number;
    articles_analyzed?: number;
  };
}

interface CoOccurrenceResult {
  success: boolean;
  message: string;
  results: {
    total_terms: number;
    articles_processed: number;
    sentences_processed: number;
    co_occurrences_inserted: number;
    final_count: number;
  };
}

interface MatrixData {
  row_terms: string[];
  col_terms: string[];
  matrix: number[][];
  co_occurrences: Array<{
    term1: string;
    term2: string;
    frequency: number;
    strength: number;
  }>;
  article_details?: Record<string, ArticleInfo[]>;
  all_terms?: string[];
  full_matrix?: number[][];
}

interface VisualizationSelection {
  xGroup: string;
  xSubGroup: string;
  yGroup: string;
  ySubGroup: string;
}

const isMatrixData = (data: any): data is MatrixResponseData =>
  data && "row_terms" in data && "col_terms" in data && "matrix" in data;

const isSankeyData = (data: any): data is SankeyData =>
  data && "nodes" in data && "links" in data;

const HomePage: React.FC = () => {
  const [tables, setTables] = useState<DatabaseTable[]>([]);
  const [loading, setLoading] = useState(false);
  const [taxonomyLoading, setTaxonomyLoading] = useState(false);
  const [coOccurrenceLoading, setCoOccurrenceLoading] = useState(false);
  const [visualizationLoading, setVisualizationLoading] = useState(false);
  const [sankeyLoading, setSankeyLoading] = useState(false);
  const [message, setMessage] = useState<{
    type: "success" | "error" | "info" | "warning";
    text: string;
  } | null>(null);

  const [importPreview, setImportPreview] = useState<Record<string, any>[]>([]);
  const [coOccurrenceResult, setCoOccurrenceResult] =
    useState<CoOccurrenceResult | null>(null);

  // helper to truncate long strings to a maximum number of words
  const truncateWords = (text: string, limit = 20) => {
    if (!text) return "";
    const words = text.trim().split(/\s+/);
    if (words.length <= limit) return text;
    return words.slice(0, limit).join(" ") + "...";
  };
  const [backendConnected, setBackendConnected] = useState(false);
  const [tableStructure, setTableStructure] = useState<{
    columns: string[];
    sampleData: Record<string, any>[];
  }>({ columns: [], sampleData: [] });
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(
    null,
  );
  const [keywordAnalyzing, setKeywordAnalyzing] = useState(false);
  const [keywordAnalysisResult, setKeywordAnalysisResult] =
    useState<AnalysisResult | null>(null);

  const [articleDialogOpen, setArticleDialogOpen] = useState(false);
  const [selectedArticles, setSelectedArticles] = useState<ArticleInfo[]>([]);
  const [selectedTermPair, setSelectedTermPair] = useState<{
    term1: string;
    term2: string;
  } | null>(null);

  const [visualizationDialogOpen, setVisualizationDialogOpen] = useState(false);
  const [matrixData, setMatrixData] = useState<MatrixData | null>(null);
  const [visualizationSelection, setVisualizationSelection] =
    useState<VisualizationSelection>({
      xGroup: "",
      xSubGroup: "",
      yGroup: "",
      ySubGroup: "",
    });
  const [availableGroups, setAvailableGroups] = useState<string[]>([]);
  const [availableSubGroups, setAvailableSubGroups] = useState<
    Record<string, string[]>
  >({});

  const [sankeyDialogOpen, setSankeyDialogOpen] = useState(false);
  const [sankeyData, setSankeyData] = useState<SankeyData | null>(null);
  const [sankeyStages, setSankeyStages] = useState<string[]>([
    "Stage 1",
    "Stage 2",
    "Stage 3",
  ]);
  const [selectedSankeyGroups, setSelectedSankeyGroups] = useState<string[]>(
    [],
  );
  const [stageGroupBy, setStageGroupBy] = useState<("sub_group" | "tag")[]>([
    "sub_group",
    "sub_group",
    "sub_group",
  ]);

  useEffect(() => {
    checkBackend();
    fetchTables();
  }, []);

  const checkBackend = async () => {
    try {
      const response = await axios.get<ApiResponse>(`${API_URL}/health`);
      setBackendConnected(response.data.status === "healthy");
      if (!response.data.status)
        setMessage({ type: "error", text: "Cannot connect to backend" });
    } catch (error: any) {
      setBackendConnected(false);
      setMessage({
        type: "error",
        text: `Cannot connect to backend: ${error.message}`,
      });
    }
  };

  const fetchTables = async () => {
    try {
      const response = await axios.get<ApiResponse>(`${API_URL}/tables`);
      if (response.data.tables) {
        const tableData = (response.data.tables as any[]).map(
          (table: string | DatabaseTable) =>
            typeof table === "string"
              ? { name: table, row_count: 0, columns: [] }
              : (table as DatabaseTable),
        );
        setTables(tableData);
      }
    } catch (error) {
      console.error("Error fetching tables:", error);
    }
  };

  const fetchTableData = async (tableName: string, limit = 2) => {
    try {
      const response = await axios.get<ApiResponse>(
        `${API_URL}/data/${tableName}`,
      );
      if (response.data.table_data?.length) {
        const columnOrder = [
          "title",
          "authors",
          "year",
          "journal",
          "doi",
          "key_words",
          "abstract",
          "full_text",
          "citation_count",
        ];
        const truncationConfig: Record<string, number> = {
          title: 50,
          authors: 40,
          journal: 30,
          key_words: 50,
          abstract: 80,
          full_text: 60,
        };

        const sampleData = response.data.table_data
          .slice(0, limit)
          .map((record: Record<string, any>) => {
            const processed: Record<string, any> = {};
            columnOrder.forEach((col) => {
              if (record[col] != null) {
                let value = record[col];
                if (col === "key_words" && Array.isArray(value))
                  value = value.join(", ");
                if (
                  col in truncationConfig &&
                  typeof value === "string" &&
                  value.length > truncationConfig[col]
                ) {
                  value = `${value.substring(0, truncationConfig[col])}...`;
                }
                processed[col] = value;
              }
            });
            return processed;
          });

        setTableStructure({ columns: columnOrder, sampleData });
        return true;
      }
      setTableStructure({ columns: [], sampleData: [] });
      return false;
    } catch (error: any) {
      setMessage({
        type: "error",
        text: `Failed to fetch data: ${error.message}`,
      });
      return false;
    }
  };

  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setMessage(null);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("table_name", "articles");

    try {
      const response = await axios.post<ApiResponse>(
        `${API_URL}/import/excel`,
        formData,
        {
          headers: { "Content-Type": "multipart/form-data" },
        },
      );

      setMessage({
        type: "success",
        text: response.data.message || "Excel file uploaded successfully",
      });
      fetchTables();
      setTimeout(() => fetchTableData("articles", 2), 300);

      // show the preview rows returned from backend (top 3 inserted records)
      setImportPreview(response.data.preview || []);
    } catch (error: any) {
      setMessage({
        type: "error",
        text: error.response?.data?.error || "Excel upload failed",
      });
      // on error keep previous behavior for debugging
      setImportPreview([
        {
          "File Name": file.name,
          "File Size": `${(file.size / 1024).toFixed(2)} KB`,
          Table: "articles",
          Status: "Error",
          Error: error.response?.data?.error || "Upload failed",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleTaxonomyUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setTaxonomyLoading(true);
    setMessage(null);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("table_name", "terms");

    try {
      const response = await axios.post<ApiResponse>(
        `${API_URL}/import/excel`,
        formData,
        {
          headers: { "Content-Type": "multipart/form-data" },
        },
      );

      setMessage({
        type: "success",
        text: response.data.message || "Taxonomy file uploaded successfully",
      });
      fetchTables();
      fetchAvailableGroups();
    } catch (error: any) {
      setMessage({
        type: "error",
        text: error.response?.data?.error || "Taxonomy upload failed",
      });
    } finally {
      setTaxonomyLoading(false);
    }
  };

  const downloadTemplate = async () => {
    try {
      const response = await axios.get(
        `${API_URL}/template/download/articles`,
        { responseType: "blob" },
      );
      const timestamp = new Date().toISOString().slice(0, 10);
      const filename = `articles_template_${timestamp}.xlsx`;
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
      }, 100);
      setMessage({
        type: "success",
        text: `Template "${filename}" download started.`,
      });
    } catch {
      setMessage({ type: "error", text: "Failed to download template." });
    }
  };

  const handleCoOccurrenceAnalysis = async () => {
    if (!backendConnected) {
      setMessage({ type: "error", text: "Backend not connected" });
      return;
    }

    const termsTable = tables.find((t) => t.name === "terms");
    const articlesTable = tables.find((t) => t.name === "articles");

    if (!termsTable?.row_count) {
      setMessage({
        type: "error",
        text: "No terms found. Please run term analysis first.",
      });
      return;
    }

    if (!articlesTable?.row_count) {
      setMessage({
        type: "error",
        text: "No articles found. Please upload articles first.",
      });
      return;
    }

    setCoOccurrenceLoading(true);
    setCoOccurrenceResult(null);
    setMessage(null);

    try {
      const response = await axios.post<ApiResponse>(
        `${API_URL}/analyze/co-occurrences`,
      );

      if (response.data.success) {
        const result: CoOccurrenceResult = {
          success: true,
          message: response.data.message || "Co-occurrence analysis completed",
          results: response.data.co_occurrence_results || {
            total_terms: 0,
            articles_processed: 0,
            sentences_processed: 0,
            co_occurrences_inserted: 0,
            final_count: 0,
          },
        };
        setCoOccurrenceResult(result);
        setMessage({
          type: "success",
          text: response.data.message || "Co-occurrence analysis completed",
        });
        fetchTables();
      } else {
        setMessage({
          type: "error",
          text: response.data.error || "Co-occurrence analysis failed",
        });
      }
    } catch (error: any) {
      setMessage({
        type: "error",
        text:
          error.response?.data?.error ||
          "Co-occurrence analysis request failed",
      });
    } finally {
      setCoOccurrenceLoading(false);
    }
  };

  const fetchAvailableGroups = async () => {
    try {
      const termsTable = tables.find((t) => t.name === "terms");
      if (!termsTable?.row_count) return;

      const response = await axios.get<ApiResponse>(
        `${API_URL}/data/terms?limit=10000`,
      );
      const termsData = response.data.data;

      if (termsData && Array.isArray(termsData) && termsData.length) {
        const groups = new Set<string>();
        const subGroupsMap: Record<string, Set<string>> = {};

        termsData.forEach((term: any) => {
          if (term.group_name?.trim()) {
            const groupName = term.group_name.trim();
            groups.add(groupName);

            if (!subGroupsMap[groupName]) subGroupsMap[groupName] = new Set();
            if (term.sub_group?.trim())
              subGroupsMap[groupName].add(term.sub_group.trim());
          }

          if (term.category?.trim()) {
            const categoryName = term.category.trim();
            groups.add(categoryName);

            if (!subGroupsMap[categoryName])
              subGroupsMap[categoryName] = new Set();
          }
        });

        const groupsArray = Array.from(groups).sort();
        const subGroupsObject: Record<string, string[]> = {};

        Object.keys(subGroupsMap).forEach((group) => {
          subGroupsObject[group] = Array.from(subGroupsMap[group]).sort();
        });

        setAvailableGroups(groupsArray);
        setAvailableSubGroups(subGroupsObject);

        if (groupsArray.length) {
          const firstGroup = groupsArray[0];
          const firstSubGroup = subGroupsObject[firstGroup]?.[0] || "";

          setVisualizationSelection({
            xGroup: firstGroup,
            xSubGroup: firstSubGroup,
            yGroup: firstGroup,
            ySubGroup: firstSubGroup,
          });

          setSelectedSankeyGroups(groupsArray.slice(0, 3));
          setStageGroupBy(
            Array(groupsArray.slice(0, 3).length).fill("sub_group"),
          );
        }
      }
    } catch (error) {
      console.error("Error fetching groups:", error);
    }
  };

  const handleVisualizeClick = async () => {
    if (!backendConnected) {
      setMessage({ type: "error", text: "Backend not connected" });
      return;
    }

    const termsTable = tables.find((t) => t.name === "terms");
    const coOccurrenceTable = tables.find((t) => t.name === "co_occurrences");

    if (!termsTable?.row_count) {
      setMessage({
        type: "error",
        text: "No terms found. Please run term analysis and upload taxonomy first.",
      });
      return;
    }

    if (!coOccurrenceTable?.row_count) {
      setMessage({
        type: "error",
        text: "No co-occurrence data found. Please run co-occurrence analysis first.",
      });
      return;
    }

    await fetchAvailableGroups();
    setVisualizationDialogOpen(true);
  };

  const handleSankeyClick = async () => {
    if (!backendConnected) {
      setMessage({ type: "error", text: "Backend not connected" });
      return;
    }

    const termsTable = tables.find((t) => t.name === "terms");
    const coOccurrenceTable = tables.find((t) => t.name === "co_occurrences");

    if (!termsTable?.row_count) {
      setMessage({
        type: "error",
        text: "No terms found. Please run term analysis and upload taxonomy first.",
      });
      return;
    }

    if (!coOccurrenceTable?.row_count) {
      setMessage({
        type: "error",
        text: "No co-occurrence data found. Please run co-occurrence analysis first.",
      });
      return;
    }

    const initialGroups = availableGroups.slice(0, 3);
    setSelectedSankeyGroups(initialGroups);
    setStageGroupBy(Array(initialGroups.length).fill("sub_group"));
    setSankeyDialogOpen(true);
  };

  const handleAddStage = () => {
    if (sankeyStages.length < 5) {
      setSankeyStages([...sankeyStages, `Stage ${sankeyStages.length + 1}`]);
      setSelectedSankeyGroups([...selectedSankeyGroups, ""]);
      setStageGroupBy([...stageGroupBy, "sub_group"]);
    }
  };

  const handleRemoveStage = (index: number) => {
    if (sankeyStages.length > 2) {
      setSankeyStages(sankeyStages.filter((_, i) => i !== index));
      setSelectedSankeyGroups(
        selectedSankeyGroups.filter((_, i) => i !== index),
      );
      setStageGroupBy(stageGroupBy.filter((_, i) => i !== index));
    }
  };

  const handleStageGroupChange = (index: number, group: string) => {
    const newGroups = [...selectedSankeyGroups];
    newGroups[index] = group;
    setSelectedSankeyGroups(newGroups);
  };

  const handleStageGroupByChange = (
    index: number,
    value: "sub_group" | "tag",
  ) => {
    const newGroupBy = [...stageGroupBy];
    newGroupBy[index] = value;
    setStageGroupBy(newGroupBy);
  };

  const generateSankeyData = async () => {
    const validGroups = selectedSankeyGroups.filter((g) => g?.trim());

    if (validGroups.length < 2) {
      setMessage({
        type: "error",
        text: "Please select at least 2 groups for the Sankey diagram.",
      });
      return;
    }

    setSankeyLoading(true);
    setSankeyDialogOpen(false);

    try {
      const response = await axios.post<ApiResponse>(
        `${API_URL}/analyze/sankey-data`,
        {
          groups: validGroups,
          groupBy: stageGroupBy.slice(0, validGroups.length),
        },
      );

      if (response.data.success) {
        const sankeyResponseData =
          response.data.data || response.data.sankey_data;

        if (sankeyResponseData && isSankeyData(sankeyResponseData)) {
          setSankeyData(sankeyResponseData);
          setMessage({
            type: "success",
            text: "Sankey diagram generated successfully",
          });
        } else {
          setMessage({
            type: "error",
            text: "Invalid Sankey data structure received from backend",
          });
        }
      } else {
        setMessage({
          type: "error",
          text: response.data.error || "Failed to generate Sankey diagram",
        });
      }
    } catch (error: any) {
      setMessage({
        type: "error",
        text:
          error.response?.data?.error || "Failed to generate Sankey diagram",
      });
    } finally {
      setSankeyLoading(false);
    }
  };

  const handleGroupChange = (axis: "x" | "y") => (event: SelectChangeEvent) => {
    const group = event.target.value;
    setVisualizationSelection((prev) => ({
      ...prev,
      [`${axis}Group`]: group,
      [`${axis}SubGroup`]: availableSubGroups[group]?.[0] || "",
    }));
  };

  const handleSubGroupChange =
    (axis: "x" | "y") => (event: SelectChangeEvent) => {
      setVisualizationSelection((prev) => ({
        ...prev,
        [`${axis}SubGroup`]: event.target.value,
      }));
    };

  const handleCellClick = (rowTerm: string, colTerm: string) => {
    if (!matrixData?.article_details) {
      setMessage({
        type: "info",
        text: `No article details available for this visualization`,
      });
      return;
    }

    const pairKey1 = `${rowTerm}|${colTerm}`;
    const pairKey2 = `${colTerm}|${rowTerm}`;

    let articles =
      matrixData.article_details[pairKey1] ||
      matrixData.article_details[pairKey2];

    if (articles?.length) {
      setSelectedArticles(articles);
      setSelectedTermPair({ term1: rowTerm, term2: colTerm });
      setArticleDialogOpen(true);
    } else {
      setMessage({
        type: "info",
        text: `No articles found for co-occurrence between "${rowTerm}" and "${colTerm}"`,
      });
    }
  };

  const generateVisualization = async () => {
    setVisualizationLoading(true);
    setVisualizationDialogOpen(false);

    try {
      const requestData = {
        xGroup: visualizationSelection.xGroup,
        xSubGroup: visualizationSelection.xSubGroup || null,
        yGroup: visualizationSelection.yGroup || visualizationSelection.xGroup,
        ySubGroup: visualizationSelection.ySubGroup || null,
      };

      const response = await axios.post<ApiResponse>(
        `${API_URL}/analyze/co-occurrence-matrix`,
        requestData,
      );

      if (response.data.success) {
        const matrixResponseData =
          response.data.data || response.data.matrix_data;

        if (matrixResponseData && isMatrixData(matrixResponseData)) {
          setMatrixData(matrixResponseData);
          setMessage({
            type: "success",
            text: "Visualization generated successfully",
          });
        } else {
          setMessage({
            type: "error",
            text: "Invalid matrix data received from backend",
          });
        }
      } else {
        setMessage({
          type: "error",
          text: response.data.error || "Failed to generate visualization",
        });
      }
    } catch (error: any) {
      setMessage({
        type: "error",
        text: error.response?.data?.error || "Failed to generate visualization",
      });
    } finally {
      setVisualizationLoading(false);
    }
  };

  const handleAnalyzeAbstracts = async () => {
    if (!backendConnected) {
      setMessage({ type: "error", text: "Backend not connected" });
      return;
    }

    const articlesTable = tables.find((t) => t.name === "articles");
    if (!articlesTable?.row_count) {
      setMessage({
        type: "error",
        text: "No articles found. Please upload articles with abstracts first.",
      });
      return;
    }

    setAnalyzing(true);
    setAnalysisResult(null);
    setMessage(null);

    try {
      const response = await axios.post<ApiResponse>(
        `${API_URL}/analyze/abstracts`,
      );

      if (response.data.success) {
        const result: AnalysisResult = {
          success: true,
          message: response.data.message || "Abstract analysis completed",
          summary: response.data.summary || {
            total_terms: 0,
            total_frequency: 0,
            output_file: "",
            download_url: "",
            source: "abstracts",
          },
          top_terms: response.data.top_terms || [],
          file_info: {
            filename:
              response.data.summary?.output_file || "abstract_analysis.xlsx",
            size: response.data.file_info?.size || 0,
            terms_analyzed: response.data.summary?.total_terms || 0,
            articles_analyzed:
              response.data.summary?.article_count || articlesTable.row_count,
          },
        };
        setAnalysisResult(result);
        setMessage({
          type: "success",
          text: response.data.message || "Abstract analysis completed",
        });
        fetchTables();
      } else {
        setMessage({
          type: "error",
          text: response.data.error || "Abstract analysis failed",
        });
      }
    } catch (error: any) {
      setMessage({
        type: "error",
        text: error.response?.data?.error || "Abstract analysis request failed",
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleAnalyzeKeywords = async () => {
    if (!backendConnected) {
      setMessage({ type: "error", text: "Backend not connected" });
      return;
    }

    const articlesTable = tables.find((t) => t.name === "articles");
    if (!articlesTable?.row_count) {
      setMessage({
        type: "error",
        text: "No articles found. Please upload articles with keywords first.",
      });
      return;
    }

    setKeywordAnalyzing(true);
    setKeywordAnalysisResult(null);
    setMessage(null);

    try {
      const response = await axios.post<ApiResponse>(
        `${API_URL}/analyze/keywords`,
      );

      if (response.data.success) {
        const result: AnalysisResult = {
          success: true,
          message: response.data.message || "Keyword analysis completed",
          summary: response.data.summary || {
            total_terms: 0,
            total_frequency: 0,
            output_file: "",
            download_url: "",
            source: "keywords",
          },
          top_terms: response.data.top_terms || [],
          file_info: {
            filename:
              response.data.summary?.output_file || "keyword_analysis.xlsx",
            size: response.data.file_info?.size || 0,
            terms_analyzed: response.data.summary?.total_terms || 0,
            articles_analyzed:
              response.data.summary?.article_count || articlesTable.row_count,
          },
        };
        setKeywordAnalysisResult(result);
        setMessage({
          type: "success",
          text: response.data.message || "Keyword analysis completed",
        });
        fetchTables();
      } else {
        setMessage({
          type: "error",
          text: response.data.error || "Keyword analysis failed",
        });
      }
    } catch (error: any) {
      setMessage({
        type: "error",
        text: error.response?.data?.error || "Keyword analysis request failed",
      });
    } finally {
      setKeywordAnalyzing(false);
    }
  };

  const downloadAnalysisResults = async (result: AnalysisResult) => {
    if (!result?.summary?.download_url) return;

    try {
      setMessage({ type: "info", text: "Preparing file for download..." });
      const response = await axios.get(result.summary.download_url, {
        responseType: "blob",
      });
      const timestamp = new Date()
        .toLocaleString("en-US")
        .replace(/[/,:]/g, "-")
        .replace(/\s+/g, "_");
      const filename =
        result.summary.output_file ||
        `${result.summary.source || "terms"}_analysis_${timestamp}.xlsx`;
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
        const fileSize = response.data.size || response.data.byteLength || 0;
        setMessage({
          type: "success",
          text: `File "${filename}" (${(fileSize / 1024).toFixed(1)} KB) download started.`,
        });
      }, 500);
    } catch (error: any) {
      setMessage({
        type: "error",
        text: `Failed to download: ${error.message}`,
      });
    }
  };

  const handleDeleteAllRecords = async () => {
    try {
      setDeleting(true);
      const response = await axios.delete<ApiResponse>(
        `${API_URL}/data/clear-all`,
      );
      setMessage({
        type: "success",
        text: response.data.message || "All records deleted",
      });
      fetchTables();
      setImportPreview([]);
      setAnalysisResult(null);
      setKeywordAnalysisResult(null);
      setCoOccurrenceResult(null);
      setMatrixData(null);
      setSankeyData(null);
      setTableStructure({ columns: [], sampleData: [] });
      setAvailableGroups([]);
      setAvailableSubGroups({});
    } catch (error: any) {
      setMessage({
        type: "error",
        text: error.response?.data?.error || "Failed to delete records",
      });
    } finally {
      setDeleting(false);
      setDeleteDialogOpen(false);
    }
  };

  const handleDeleteTable = async (tableName: string) => {
    if (!window.confirm(`Delete all records from ${tableName}?`)) return;

    try {
      const response = await axios.delete<ApiResponse>(
        `${API_URL}/data/clear/${tableName}`,
      );
      setMessage({
        type: "success",
        text: response.data.message || `Table ${tableName} cleared`,
      });
      fetchTables();

      if (tableName === "articles") {
        setAnalysisResult(null);
        setKeywordAnalysisResult(null);
        setTableStructure({ columns: [], sampleData: [] });
      } else if (tableName === "terms") {
        setCoOccurrenceResult(null);
        setMatrixData(null);
        setSankeyData(null);
        setAvailableGroups([]);
        setAvailableSubGroups({});
      } else if (tableName === "co_occurrences") {
        setCoOccurrenceResult(null);
        setMatrixData(null);
        setSankeyData(null);
      }
    } catch (error: any) {
      setMessage({
        type: "error",
        text:
          error.response?.data?.error || `Failed to clear table ${tableName}`,
      });
    }
  };

  const hasArticlesData = () =>
    (tables.find((t) => t.name === "articles")?.row_count ?? 0) > 0;
  const hasKeywordsData = () =>
    (tables.find((t) => t.name === "articles")?.row_count ?? 0) > 0;
  const hasTermsData = () =>
    (tables.find((t) => t.name === "terms")?.row_count ?? 0) > 0;
  const hasCoOccurrenceData = () =>
    (tables.find((t) => t.name === "co_occurrences")?.row_count ?? 0) > 0;

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      {/* Header Section */}
      <Box sx={{ mb: 4, textAlign: "center" }}>
        <Typography variant="h3" sx={{ fontWeight: "bold" }}>
          Searching-Mapping-Visualising
        </Typography>
        <Typography variant="h6" color="text.secondary">
          NLP-supported Research Literature Taxonomy Analysis System
        </Typography>
        <Chip
          label={
            backendConnected
              ? "✅ Backend Connected"
              : "❌ Backend Disconnected"
          }
          color={backendConnected ? "success" : "error"}
          sx={{ mt: 2, mr: 2 }}
        />
        <Button
          variant="outlined"
          size="small"
          sx={{ mt: 2 }}
          onClick={() =>
            axios
              .get(`${API_URL}/analyze/test`)
              .then((res) =>
                setMessage({
                  type: res.data.success ? "success" : "error",
                  text: res.data.message || "Test completed",
                }),
              )
              .catch((err) =>
                setMessage({
                  type: "error",
                  text: "NLP test failed: " + err.message,
                }),
              )
          }
        >
          Test NLP System
        </Button>
      </Box>

      {/* STEP 1: Environment Setup */}
      <Paper sx={{ p: 3, mb: 4 }}>
        <Typography
          variant="h5"
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
            color: "primary.main",
            mb: 2,
          }}
        >
          📋 STEP 1: Environment Setup
        </Typography>

        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Box sx={{ bgcolor: "#f5f5f5", p: 2, borderRadius: 1, mb: 2 }}>
              <Typography variant="subtitle2" gutterBottom>
                🚀 One-Command Setup:
              </Typography>
              <div>
                <strong>Windows:</strong> <code>setup.bat</code>
              </div>
              <div style={{ marginTop: "8px" }}>
                <strong>Mac/Linux:</strong>{" "}
                <code>chmod +x setup.sh &amp;&amp; ./setup.sh</code>
              </div>
              <Box sx={{ mt: 2, pt: 2, borderTop: "1px dashed #ccc" }}>
                <Typography variant="subtitle2" gutterBottom>
                  📋 Prerequisites Checked:
                </Typography>
                <ul style={{ margin: 0, paddingLeft: "20px" }}>
                  <li>Python 3.9.6 (exact version required)</li>
                  <li>Node.js 20.9.0 LTS (recommended)</li>
                  <li>npm (comes with Node.js)</li>
                </ul>
              </Box>
            </Box>

            <Box sx={{ bgcolor: "#e8f5e8", p: 2, borderRadius: 1 }}>
              <Typography variant="subtitle2" gutterBottom>
                🎯 To Start the Application:
              </Typography>
              <div style={{ marginTop: "8px" }}>
                <strong>Terminal 1 - Backend:</strong>{" "}
                <code>cd backend &amp;&amp; python app.py</code>
              </div>
              <div style={{ marginTop: "8px" }}>
                <strong>Terminal 2 - Frontend:</strong>{" "}
                <code>cd frontend &amp;&amp; npm start</code>
              </div>
              <div style={{ marginTop: "8px", color: "#2e7d32" }}>
                ⚡ Frontend will open at http://localhost:3000
              </div>
            </Box>
          </Grid>

          <Grid size={{ xs: 12, md: 6 }}>


            <Box
              sx={{
                bgcolor: "#e3f2fd",
                p: 2,
                borderRadius: 1,
                height: "fit-content",
              }}
            >            <Typography variant="subtitle2" gutterBottom>
            ✅ Setup Script Automatically:
          </Typography>
              <ul style={{ margin: 0, paddingLeft: "20px" }}>
                <li><strong>Checks prerequisites:</strong> Python 3.9.6, Node.js 20.9.0, npm</li>
                <li><strong>Backend:</strong>
                  <ul style={{ marginTop: "4px", marginBottom: "4px" }}>
                    <li>Installs Python dependencies</li>
                    <li>Downloads NLTK language data</li>
                  </ul>
                </li>
                <li><strong>Frontend:</strong>
                  <ul style={{ marginTop: "4px", marginBottom: "4px" }}>
                    <li>Installs Node.js dependencies via npm install</li>
                    <li>Creates .env file with host configuration</li>
                  </ul>
                </li>
                <li><strong>Data directories:</strong> Creates uploads and downloads folders/</li>
                <li><strong>Installation summary:</strong> Shows final status of all components</li>
              </ul>

              <Box sx={{ mt: 2, p: 1.5, bgcolor: "#fff", borderRadius: 1 }}>
                <Typography variant="caption" sx={{ color: "#666" }}>
                  💡 The script validates exact Python version (3.9.6) and recommends Node.js v20.9.0 for optimal compatibility.
                  Remember to activate the correct environment before running the backend.
                </Typography>
              </Box>
            </Box>
          </Grid>
        </Grid>
      </Paper>
      {/* Two Column Layout */}
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          gap: 4,
          mb: 4,
        }}
      >
        {/* Left Column: Import and Analysis Steps */}
        <Box sx={{ width: { xs: "100%", md: "50%" } }}>
          <Paper sx={{ p: 3, height: "100%" }}>
            {/* STEP 2: Import Data File */}
            <Typography
              variant="h5"
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                color: "primary.main",
              }}
            >
              <UploadIcon /> STEP 2: Import Data File
            </Typography>

            <Box sx={{ mt: 2 }}>
              <Button
                variant="outlined"
                startIcon={<DownloadIcon />}
                onClick={downloadTemplate}
                fullWidth
                disabled={!backendConnected}
              >
                Download articles_template.xlsx
              </Button>
            </Box>

            <Box sx={{ mt: 3, mb: 3 }}>
              <input
                accept=".xlsx,.xls"
                style={{ display: "none" }}
                id="excel-upload-input"
                type="file"
                onChange={handleFileUpload}
                disabled={!backendConnected || loading}
              />
              <label htmlFor="excel-upload-input">
                <Button
                  variant="contained"
                  component="span"
                  fullWidth
                  size="large"
                  startIcon={<UploadIcon />}
                  disabled={!backendConnected || loading}
                  sx={{
                    height: 50,
                    border: "2px dashed",
                    borderColor: "primary.main",
                    py: 1.5,
                  }}
                >
                  {backendConnected
                    ? "Click to Upload Article Excel File (.xlsx or .xls)"
                    : "Start Backend First"}
                </Button>
              </label>
            </Box>

            {loading && (
              <Box sx={{ mt: 2 }}>
                <LinearProgress />
                <Typography
                  variant="caption"
                  sx={{ display: "block", textAlign: "center" }}
                >
                  Uploading and processing Excel file...
                </Typography>
              </Box>
            )}



            {/* STEP 3: NLP Analysis */}
            <Typography
              variant="h5"
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                color: "primary.main",
                mt: 2,
              }}
            >
              <AnalyticsIcon /> STEP 3: NLP Analysis
            </Typography>

            <Box
              sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 2 }}
            >
              <Button
                variant="contained"
                color="success"
                fullWidth
                onClick={handleAnalyzeKeywords}
                disabled={
                  !backendConnected || keywordAnalyzing || !hasKeywordsData()
                }
                startIcon={<TagIcon />}
                sx={{ py: 1.5 }}
              >
                {keywordAnalyzing
                  ? "Analyzing Keywords..."
                  : "Analyze Keywords"}
              </Button>
              <Button
                variant="contained"
                color="success"
                fullWidth
                onClick={handleAnalyzeAbstracts}
                disabled={!backendConnected || analyzing || !hasArticlesData()}
                startIcon={<DescriptionIcon />}
                sx={{ py: 1.5 }}
              >
                {analyzing ? "Analyzing Abstracts..." : "Analyze Abstracts"}
              </Button>
            </Box>

            {!hasArticlesData() && (
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: "block", textAlign: "center", mt: 2 }}
              >
                Upload articles with abstracts and keywords to enable NLP
                analysis
              </Typography>
            )}

            {/* STEP 4: Upload Term Taxonomy */}
            <Typography
              variant="h5"
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                color: "primary.main",
                mt: 3,
              }}
            >
              <CategoryIcon /> STEP 4: Upload Term Taxonomy
            </Typography>

            <Box sx={{ mt: 2 }}>
              <input
                accept=".xlsx,.xls"
                style={{ display: "none" }}
                id="taxonomy-upload-input"
                type="file"
                onChange={handleTaxonomyUpload}
                disabled={!backendConnected || taxonomyLoading}
              />
              <label htmlFor="taxonomy-upload-input">
                <Button
                  variant="contained"
                  component="span"
                  fullWidth
                  size="large"
                  startIcon={<UploadIcon />}
                  disabled={!backendConnected || taxonomyLoading}
                  sx={{
                    height: 50,
                    border: "2px dashed",
                    borderColor: "success.main",
                    backgroundColor: "action.hover",
                    color: "success.main",
                  }}
                >
                  {backendConnected
                    ? "Upload Term Taxonomy File (.xlsx or .xls)"
                    : "Start Backend First"}
                </Button>
              </label>

              {taxonomyLoading && (
                <Box sx={{ mt: 2 }}>
                  <LinearProgress color="success" />
                  <Typography
                    variant="caption"
                    sx={{ display: "block", textAlign: "center" }}
                  >
                    Uploading and processing taxonomy file...
                  </Typography>
                </Box>
              )}
            </Box>

            {/* STEP 5: Co-occurrence Analysis */}
            <Typography
              variant="h5"
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                color: "primary.main",
                mt: 3,
              }}
            >
              <ShareIcon /> STEP 5: Co-occurrence Analysis
            </Typography>

            <Box sx={{ mt: 2 }}>
              <Button
                variant="contained"
                color="warning"
                fullWidth
                size="large"
                onClick={handleCoOccurrenceAnalysis}
                disabled={
                  !backendConnected ||
                  coOccurrenceLoading ||
                  !hasTermsData() ||
                  !hasArticlesData()
                }
                startIcon={<ShareIcon />}
                sx={{ height: 60, py: 1.5 }}
              >
                {coOccurrenceLoading
                  ? "Analyzing Co-occurrences..."
                  : "Run Co-occurrence Analysis"}
              </Button>

              {coOccurrenceLoading && (
                <Box sx={{ mt: 2 }}>
                  <LinearProgress color="warning" />
                  <Typography
                    variant="caption"
                    sx={{ display: "block", textAlign: "center" }}
                  >
                    Analyzing term co-occurrences in full text...
                  </Typography>
                </Box>
              )}

              {(!hasTermsData() || !hasArticlesData()) && (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: "block", textAlign: "center", mt: 1 }}
                >
                  {!hasTermsData()
                    ? "No terms found. Run term analysis first."
                    : ""}
                  {!hasArticlesData()
                    ? " No articles found. Upload articles first."
                    : ""}
                </Typography>
              )}
            </Box>


            {/* STEP 6: Co-occurrence Visualization */}
            <Typography
              variant="h5"
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                color: "primary.main",
                mt: 3,
              }}
            >
              <BarChartIcon /> STEP 6: Co-occurrence Visualization
            </Typography>

            <Box sx={{ mt: 2 }}>
              <Button
                variant="contained"
                color="secondary"
                fullWidth
                size="large"
                onClick={handleVisualizeClick}
                disabled={
                  !backendConnected ||
                  visualizationLoading ||
                  !hasTermsData() ||
                  !hasCoOccurrenceData()
                }
                startIcon={<BarChartIcon />}
                sx={{ height: 60, py: 1.5 }}
              >
                {visualizationLoading
                  ? "Generating Visualization..."
                  : "Visualize Co-occurrences"}
              </Button>

              {visualizationLoading && (
                <Box sx={{ mt: 2 }}>
                  <LinearProgress color="secondary" />
                  <Typography
                    variant="caption"
                    sx={{ display: "block", textAlign: "center" }}
                  >
                    Generating co-occurrence visualization...
                  </Typography>
                </Box>
              )}

              {(!hasTermsData() || !hasCoOccurrenceData()) && (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: "block", textAlign: "center", mt: 1 }}
                >
                  {!hasTermsData()
                    ? "No terms found. Upload taxonomy first."
                    : ""}
                  {!hasCoOccurrenceData()
                    ? " No co-occurrence data found. Run co-occurrence analysis first."
                    : ""}
                </Typography>
              )}
            </Box>

            {/* STEP 7: Sankey Diagram */}
            <Typography
              variant="h5"
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                color: "primary.main",
                mt: 3,
              }}
            >
              <ShareIcon /> STEP 7: Term Connection Sankey Diagram
            </Typography>

            <Box sx={{ mt: 2 }}>
              <Button
                variant="contained"
                color="info"
                fullWidth
                size="large"
                onClick={handleSankeyClick}
                disabled={
                  !backendConnected ||
                  sankeyLoading ||
                  !hasTermsData() ||
                  !hasCoOccurrenceData() ||
                  availableGroups.length < 2
                }
                startIcon={<ShareIcon />}
                sx={{ height: 60, py: 1.5 }}
              >
                {sankeyLoading
                  ? "Generating Sankey Diagram..."
                  : "Generate Sankey Diagram"}
              </Button>

              {sankeyLoading && (
                <Box sx={{ mt: 2 }}>
                  <LinearProgress color="info" />
                  <Typography
                    variant="caption"
                    sx={{ display: "block", textAlign: "center" }}
                  >
                    Generating Sankey diagram...
                  </Typography>
                </Box>
              )}

              {(!hasTermsData() || !hasCoOccurrenceData()) && (
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: "block", textAlign: "center", mt: 1 }}
                >
                  {!hasTermsData()
                    ? "No terms found. Upload taxonomy first."
                    : ""}
                  {!hasCoOccurrenceData()
                    ? " No co-occurrence data found. Run co-occurrence analysis first."
                    : ""}
                </Typography>
              )}
            </Box>
          </Paper>
        </Box>

        {/* Right Column: Database Status */}
        <Box sx={{ width: { xs: "100%", md: "50%" } }}>
          <Paper sx={{ p: 3, height: "100%" }}>
            <Typography
              variant="h5"
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                color: "primary.main",
              }}
            >
              <TableIcon /> Database Status
            </Typography>

            {tables.length === 0 ? (
              <Box sx={{ textAlign: "center", py: 4 }}>
                <Typography color="text.secondary">No tables found.</Typography>
                <Typography variant="body2" color="text.secondary">
                  Upload Excel file to create tables.
                </Typography>
              </Box>
            ) : (
              <Box sx={{ maxHeight: 400, overflowY: "auto", pr: 1, mb: 1 }}>
                {tables.map((table) => (
                  <Card
                    key={table.name}
                    sx={{
                      mb: 2,
                      mt: 2,
                      borderLeft: 4,
                      borderColor:
                        table.name === "articles"
                          ? "primary.main"
                          : table.name === "terms"
                            ? "success.main"
                            : table.name === "co_occurrences"
                              ? "warning.main"
                              : "secondary.main",
                    }}
                  >
                    <CardContent>
                      <Box
                        sx={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <Box
                          sx={{ display: "flex", alignItems: "center", gap: 2 }}
                        >
                          <Typography variant="h6">{table.name}</Typography>
                          <Chip
                            label={`${table.row_count} records`}
                            size="small"
                            color={
                              table.name === "articles"
                                ? "primary"
                                : table.name === "terms"
                                  ? "success"
                                  : table.name === "co_occurrences"
                                    ? "warning"
                                    : "secondary"
                            }
                            variant="outlined"
                          />
                        </Box>
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => handleDeleteTable(table.name)}
                          disabled={table.row_count === 0}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Box>
                    </CardContent>
                  </Card>
                ))}
              </Box>
            )}

            {tables.length > 0 && (
              <Typography
                variant="caption"
                color="error"
                sx={{ display: "block", textAlign: "center", mb: 1 }}
              >
                <WarningIcon
                  fontSize="inherit"
                  sx={{ verticalAlign: "middle", mr: 0.5 }}
                />{" "}
                Delete All will permanently remove all data
              </Typography>
            )}

            <Box sx={{ display: "flex", gap: 2, mb: 4 }}>
              <Button
                variant="outlined"
                fullWidth
                onClick={fetchTables}
                disabled={!backendConnected}
                startIcon={<TableIcon />}
              >
                Refresh Status
              </Button>
              <Button
                variant="contained"
                color="error"
                fullWidth
                onClick={() => setDeleteDialogOpen(true)}
                disabled={!backendConnected || tables.length === 0}
                startIcon={<DeleteIcon />}
              >
                Delete All
              </Button>
            </Box>

            {message?.type === "success" && (
              <Alert
                severity="success"
                sx={{ mt: 2, mb: 2 }}
                onClose={() => setMessage(null)}
              >
                {message.text}
              </Alert>
            )}

            <Box sx={{ flex: 1 }}>
              <Typography
                variant="h5"
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1,
                  color: "primary.main",
                  mb: 2,
                }}
              >
                <TableIcon /> NLP Analysis Features
              </Typography>
              <Alert severity="info">
                <ul>
                  <li>
                    <strong>Abstract Analysis:</strong> Extracts nouns with
                    frequency and TF-IDF
                  </li>
                  <li>
                    <strong>Keyword Analysis:</strong> Parses and analyzes
                    key_words column
                  </li>
                  <li>
                    <strong>Frequency Analysis:</strong> Counts term occurrences
                  </li>
                  <li>
                    <strong>TF-IDF Scoring:</strong> Computes importance scores
                  </li>
                  <li>
                    <strong>Excel Export:</strong> Generates terms table
                  </li>
                  <li>
                    <strong>Taxonomy Upload:</strong> Import edited term file
                    with Group, Sub_group, Tag, Category
                  </li>
                  <li>
                    <strong>Co-occurrence Analysis:</strong> Finds term
                    relationships within sentences
                  </li>
                  <li>
                    <strong>Co-occurrence Heatmap:</strong> Visualize term
                    co-occurrence frequencies
                  </li>
                  <li>
                    <strong>Article Viewer:</strong> Click heatmap cells to see
                    source articles
                  </li>
                  <li>
                    <strong>Sankey Diagram:</strong> Visualize term flows
                    between groups with per-stage subgroup/tag grouping
                  </li>
                </ul>
              </Alert>
            </Box>
          </Paper>
        </Box>
      </Box>

      {/* Sankey Diagram Section */}
      {sankeyData && (
        <Paper sx={{ p: 3, mb: 4 }}>
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              mb: 2,
            }}
          >
            <Typography
              variant="h6"
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                color: "info.main",
              }}
            >
              <ShareIcon /> Term Connection Sankey Diagram
            </Typography>
            <Button
              variant="outlined"
              color="info"
              onClick={() => setSankeyDialogOpen(true)}
              startIcon={<ShareIcon />}
            >
              Change Selection
            </Button>
          </Box>

          <SankeyDiagram
            data={sankeyData}
            stages={sankeyStages.slice(0, selectedSankeyGroups.length)}
            onStageChange={handleStageGroupChange}
            onStageGroupByChange={handleStageGroupByChange}
            availableGroups={availableGroups}
            selectedStages={selectedSankeyGroups}
            stageGroupBy={stageGroupBy.slice(0, selectedSankeyGroups.length)}
          />
        </Paper>
      )}

      {/* Co-occurrence Heatmap Section */}
      {matrixData ? (
        <Paper sx={{ p: 3, mb: 4 }}>
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              mb: 2,
            }}
          >
            <Typography
              variant="h6"
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                color: "secondary.main",
              }}
            >
              <BarChartIcon /> Co-occurrence Heatmap
            </Typography>
            <Button
              variant="outlined"
              color="secondary"
              onClick={() => setVisualizationDialogOpen(true)}
              startIcon={<BarChartIcon />}
            >
              Change Selection
            </Button>
          </Box>

          <Alert severity="info" sx={{ mb: 3 }}>
            Showing co-occurrence frequencies between{" "}
            <strong>{matrixData.row_terms?.length || 0} terms</strong> from{" "}
            <strong>{visualizationSelection.xGroup}</strong>
            {visualizationSelection.xSubGroup &&
              ` / ${visualizationSelection.xSubGroup}`}
            {" and "}
            <strong>{matrixData.col_terms?.length || 0} terms</strong> from{" "}
            <strong>{visualizationSelection.yGroup}</strong>
            {visualizationSelection.ySubGroup &&
              ` / ${visualizationSelection.ySubGroup}`}
          </Alert>

          {matrixData.row_terms?.length && matrixData.col_terms?.length ? (
            <CoOccurrenceHeatmap
              data={{
                row_terms: matrixData.row_terms,
                col_terms: matrixData.col_terms,
                matrix: matrixData.matrix,
                co_occurrences: matrixData.co_occurrences || [],
              }}
              xGroup={visualizationSelection.xGroup}
              yGroup={visualizationSelection.yGroup}
              onCellClick={handleCellClick}
            />
          ) : (
            <Alert severity="warning">
              No terms found in the selected groups.
            </Alert>
          )}
        </Paper>
      ) : (
        <Paper sx={{ p: 3, mb: 4 }}>
          <Alert severity="info">
            Select groups and generate a visualization to see the heatmap.
          </Alert>
        </Paper>
      )}
      {/* moved analysis/co-occurrence summaries below heatmap */}
      {analysisResult && (
        <Paper sx={{ p: 3, mb: 4 }}>
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              mb: 2,
            }}
          >
            <Typography
              variant="h6"
              sx={{ display: "flex", alignItems: "center", gap: 1 }}
            >
              <DescriptionIcon /> Abstract Analysis Results
            </Typography>
            <Box sx={{ display: "flex", gap: 2 }}>
              <Button
                variant="outlined"
                color="primary"
                onClick={() =>
                  setMessage({
                    type: "info",
                    text: `File: ${analysisResult.file_info.filename} (${(analysisResult.file_info.size / 1024).toFixed(1)} KB)`,
                  })
                }
                startIcon={<InfoIcon />}
              >
                File Info
              </Button>
              <Button
                variant="contained"
                color="primary"
                onClick={() => downloadAnalysisResults(analysisResult)}
                startIcon={<SaveIcon />}
              >
                Save Excel File
              </Button>
            </Box>
          </Box>

          <Alert severity="info" sx={{ mb: 3 }}>
            <AlertTitle>Ready to Download</AlertTitle>
            Click "Save Excel File" to download {analysisResult.summary.total_terms} terms from {analysisResult.file_info.articles_analyzed || 0} articles.
          </Alert>

          <Box
            sx={{
              display: "flex",
              flexDirection: { xs: "column", md: "row" },
              gap: 2,
              mb: 3,
            }}
          >
            <Card
              sx={{
                flex: 1,
                p: 2,
                textAlign: "center",
                bgcolor: "primary.light",
                color: "white",
              }}
            >
              <Typography variant="h4">
                {analysisResult.summary.total_terms}
              </Typography>
              <Typography variant="body2">Unique Terms</Typography>
            </Card>
            <Card
              sx={{
                flex: 1,
                p: 2,
                textAlign: "center",
                bgcolor: "secondary.light",
                color: "white",
              }}
            >
              <Typography variant="h4">
                {analysisResult.summary.total_frequency}
              </Typography>
              <Typography variant="body2">Total Frequency</Typography>
            </Card>
          </Box>

          <Typography variant="subtitle1" gutterBottom>
            <TrendingUpIcon sx={{ mr: 1, verticalAlign: "middle" }} /> Top 10 Terms (Abstracts)
          </Typography>

          <TableContainer
            sx={{
              maxHeight: 300,
              overflow: "auto",
              border: 1,
              borderColor: "divider",
              borderRadius: 1,
            }}
          >
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell
                    sx={{ fontWeight: "bold", bgcolor: "action.hover" }}
                  >
                    #
                  </TableCell>
                  <TableCell
                    sx={{ fontWeight: "bold", bgcolor: "action.hover" }}
                  >
                    Term
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{ fontWeight: "bold", bgcolor: "action.hover" }}
                  >
                    Frequency
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{ fontWeight: "bold", bgcolor: "action.hover" }}
                  >
                    TF-IDF
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {analysisResult.top_terms?.map((t, i) => (
                  <TableRow key={i} hover>
                    <TableCell>{i + 1}</TableCell>
                    <TableCell sx={{ fontWeight: "medium" }}>
                      {t.term}
                    </TableCell>
                    <TableCell align="right">{t.frequency}</TableCell>
                    <TableCell align="right">
                      {t.tfidf_score.toFixed(4)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}
      {coOccurrenceResult && (
        <Paper sx={{ p: 3, mb: 4 }}>
          <Typography
            variant="h6"
            sx={{
              mb: 2,
              color: "warning.main",
              display: "flex",
              alignItems: "center",
              gap: 1,
            }}
          >
            <ShareIcon /> Co-occurrence Analysis Results
          </Typography>

          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
            <Card
              sx={{
                p: 2,
                minWidth: 200,
                bgcolor: "warning.light",
                color: "white",
              }}
            >
              <Typography variant="h4">
                {coOccurrenceResult.results.co_occurrences_inserted}
              </Typography>
              <Typography variant="body2">Co-occurrences Inserted</Typography>
            </Card>
            <Card
              sx={{
                p: 2,
                minWidth: 200,
                bgcolor: "info.light",
                color: "white",
              }}
            >
              <Typography variant="h4">
                {coOccurrenceResult.results.articles_processed}
              </Typography>
              <Typography variant="body2">Articles Processed</Typography>
            </Card>
            <Card
              sx={{
                p: 2,
                minWidth: 200,
                bgcolor: "secondary.light",
                color: "white",
              }}
            >
              <Typography variant="h4">
                {coOccurrenceResult.results.sentences_processed}
              </Typography>
              <Typography variant="body2">Sentences Processed</Typography>
            </Card>
            <Card
              sx={{
                p: 2,
                minWidth: 200,
                bgcolor: "primary.light",
                color: "white",
              }}
            >
              <Typography variant="h4">
                {coOccurrenceResult.results.total_terms}
              </Typography>
              <Typography variant="body2">Unique Terms</Typography>
            </Card>
          </Box>
        </Paper>
      )}
      {keywordAnalysisResult && (
        <Paper sx={{ p: 3, mb: 4 }}>
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              mb: 2,
            }}
          >
            <Typography
              variant="h6"
              sx={{ display: "flex", alignItems: "center", gap: 1 }}
            >
              <TagIcon /> Keyword Analysis Results
            </Typography>
            <Button
              variant="contained"
              color="primary"
              onClick={() => downloadAnalysisResults(keywordAnalysisResult)}
              startIcon={<SaveIcon />}
            >
              Save Excel File
            </Button>
          </Box>

          <Alert severity="info" sx={{ mb: 3 }}>
            Click "Save Excel File" to download {keywordAnalysisResult.summary.total_terms} keywords from {keywordAnalysisResult.file_info.articles_analyzed || 0} articles.
          </Alert>

          <Box
            sx={{
              display: "flex",
              flexDirection: { xs: "column", md: "row" },
              gap: 2,
              mb: 3,
            }}
          >
            <Card
              sx={{
                flex: 1,
                p: 2,
                textAlign: "center",
                bgcolor: "info.light",
                color: "white",
              }}
            >
              <Typography variant="h4">
                {keywordAnalysisResult.summary.total_terms}
              </Typography>
              <Typography variant="body2">Unique Keywords</Typography>
            </Card>
            <Card
              sx={{
                flex: 1,
                p: 2,
                textAlign: "center",
                bgcolor: "secondary.light",
                color: "white",
              }}
            >
              <Typography variant="h4">
                {keywordAnalysisResult.summary.total_frequency}
              </Typography>
              <Typography variant="body2">Total Frequency</Typography>
            </Card>
          </Box>

          <Typography variant="subtitle1" gutterBottom>
            <TrendingUpIcon sx={{ mr: 1, verticalAlign: "middle" }} /> Top 10 Keywords
          </Typography>

          <TableContainer
            sx={{
              maxHeight: 300,
              overflow: "auto",
              border: 1,
              borderColor: "divider",
              borderRadius: 1,
            }}
          >
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell
                    sx={{ fontWeight: "bold", bgcolor: "action.hover" }}
                  >
                    #
                  </TableCell>
                  <TableCell
                    sx={{ fontWeight: "bold", bgcolor: "action.hover" }}
                  >
                    Keyword
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{ fontWeight: "bold", bgcolor: "action.hover" }}
                  >
                    Frequency
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{ fontWeight: "bold", bgcolor: "action.hover" }}
                  >
                    TF-IDF
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {keywordAnalysisResult.top_terms?.map((t, i) => (
                  <TableRow key={i} hover>
                    <TableCell>{i + 1}</TableCell>
                    <TableCell sx={{ fontWeight: "medium" }}>
                      {t.term}
                    </TableCell>
                    <TableCell align="right">{t.frequency}</TableCell>
                    <TableCell align="right">
                      {t.tfidf_score.toFixed(4)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}


      {/* Article Import Summary */}
      {importPreview.length > 0 && (
        <Paper sx={{ p: 3, mb: 4 }}>
          <Typography variant="h6" sx={{ mb: 2, color: "primary.main" }}>
            Article Import Summary
          </Typography>
          <TableContainer
            sx={{
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 1,
            }}
          >
            <Table size="small">
              {importPreview[0] && typeof importPreview[0] === 'object' && !importPreview[0].Error ? (
                <>
                  <TableHead>
                    <TableRow>
                      {['title', 'year', 'authors', 'abstract'].map((col) => (
                        <TableCell key={col} sx={{ fontWeight: 'bold', bgcolor: 'action.hover' }}>
                          {col.charAt(0).toUpperCase() + col.slice(1)}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {importPreview.map((row, i) => (
                      <TableRow key={i} hover>
                        {['title', 'year', 'authors', 'abstract'].map((col, j) => {
                          let cell = row[col] != null ? String(row[col]) : '';
                          if (col !== 'year') {
                            cell = truncateWords(cell, 20);
                          }
                          return <TableCell key={j}>{cell}</TableCell>;
                        })}
                      </TableRow>
                    ))}
                  </TableBody>
                </>
              ) : (
                <TableBody>
                  {Object.entries(importPreview[0]).map(([key, value]) => (
                    <TableRow key={key}>
                      <TableCell sx={{ fontWeight: "bold", width: "30%" }}>
                        {key}
                      </TableCell>
                      <TableCell>
                        {key.includes("Error") ? (
                          <span style={{ color: "#dc2626" }}>
                            {String(value)}
                          </span>
                        ) : (
                          String(value)
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              )}
            </Table>
          </TableContainer>
        </Paper>
      )}
      {tableStructure.columns.length > 0 && (
        <Paper sx={{ p: 3, mb: 4 }}>
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              mb: 2,
            }}
          >
            <Typography
              variant="h5"
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                color: "primary.main",
              }}
            >
              <TableIcon /> Articles Table Preview (First 2 Records)
            </Typography>
            <Button
              variant="outlined"
              size="small"
              onClick={() => fetchTableData("articles", 2)}
              disabled={!backendConnected}
              startIcon={<RefreshIcon />}
            >
              Refresh Preview
            </Button>
          </Box>

          <Box sx={{ mb: 2 }}>
            <Typography variant="subtitle1">
              Current Table:{" "}
              <Chip label="articles" size="small" color="primary" />
              <Chip
                label={`${tables.find((t) => t.name === "articles")?.row_count || 0} total records`}
                size="small"
                color="secondary"
                variant="outlined"
                sx={{ ml: 2 }}
              />
            </Typography>
          </Box>

          <TableContainer
            sx={{
              maxHeight: 400,
              overflow: "auto",
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 1,
            }}
          >
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ bgcolor: "primary.main", color: "white" }}>
                    #
                  </TableCell>
                  {tableStructure.columns.map((col) => (
                    <TableCell
                      key={col}
                      sx={{ bgcolor: "primary.main", color: "white" }}
                    >
                      <strong>
                        {col.charAt(0).toUpperCase() +
                          col.slice(1).replace("_", " ")}
                      </strong>
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {tableStructure.sampleData.map((row, idx) => (
                  <TableRow
                    key={idx}
                    sx={{ "&:nth-of-type(odd)": { bgcolor: "action.hover" } }}
                  >
                    <TableCell sx={{ fontWeight: "bold" }}>{idx + 1}</TableCell>
                    {tableStructure.columns.map((col) => {
                      const value = row[col];
                      if (value == null)
                        return (
                          <TableCell key={col}>
                            <span
                              style={{ color: "#999", fontStyle: "italic" }}
                            >
                              null
                            </span>
                          </TableCell>
                        );
                      if (col === "key_words") {
                        const keywords = String(value)
                          .split(",")
                          .map((k) => k.trim())
                          .filter((k) => k);
                        return (
                          <TableCell key={col}>
                            <Box
                              sx={{
                                display: "flex",
                                flexWrap: "wrap",
                                gap: "2px",
                              }}
                            >
                              {keywords.map((k, i) => (
                                <span
                                  key={i}
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    padding: "2px 6px",
                                    borderRadius: "4px",
                                    fontSize: "0.75rem",
                                    fontWeight: "500",
                                    backgroundColor: "#dbeafe",
                                    color: "#1e40af",
                                  }}
                                >
                                  {k}
                                </span>
                              ))}
                            </Box>
                          </TableCell>
                        );
                      }
                      if (col === "doi")
                        return (
                          <TableCell key={col}>
                            <a
                              href={`https://doi.org/${value}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                color: "#2563eb",
                                textDecoration: "underline dotted",
                              }}
                            >
                              {String(value)}
                            </a>
                          </TableCell>
                        );
                      return <TableCell key={col}>{String(value)}</TableCell>;
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {/* Visualization Selection Dialog */}
      <Dialog
        open={visualizationDialogOpen}
        onClose={() => setVisualizationDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle sx={{ color: "secondary.main" }}>
          <BarChartIcon sx={{ mr: 1, verticalAlign: "middle" }} /> Select Groups
          for Co-occurrence Visualization
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 3 }}>
            Choose the groups and sub-groups to visualize term co-occurrence
            patterns.
          </DialogContentText>

          <Grid container spacing={3}>
            <Grid size={{ xs: 12, md: 6 }}>
              <Typography
                variant="subtitle1"
                gutterBottom
                sx={{ fontWeight: "bold" }}
              >
                Primary Group (Rows)
              </Typography>
              <FormControl fullWidth sx={{ mb: 2 }}>
                <InputLabel>Group</InputLabel>
                <Select
                  value={visualizationSelection.xGroup}
                  label="Group"
                  onChange={handleGroupChange("x")}
                >
                  {availableGroups.map((group) => (
                    <MenuItem key={`group-${group}`} value={group}>
                      {group}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl fullWidth>
                <InputLabel>Sub-group (optional)</InputLabel>
                <Select
                  value={visualizationSelection.xSubGroup}
                  label="Sub-group (optional)"
                  onChange={handleSubGroupChange("x")}
                  disabled={
                    !visualizationSelection.xGroup ||
                    !availableSubGroups[visualizationSelection.xGroup]?.length
                  }
                >
                  <MenuItem value="">All Sub-groups</MenuItem>
                  {visualizationSelection.xGroup &&
                    availableSubGroups[visualizationSelection.xGroup]?.map(
                      (subGroup) => (
                        <MenuItem key={`x-${subGroup}`} value={subGroup}>
                          {subGroup}
                        </MenuItem>
                      ),
                    )}
                </Select>
              </FormControl>
            </Grid>

            <Grid size={{ xs: 12, md: 6 }}>
              <Typography
                variant="subtitle1"
                gutterBottom
                sx={{ fontWeight: "bold" }}
              >
                Secondary Group (Columns)
              </Typography>
              <FormControl fullWidth sx={{ mb: 2 }}>
                <InputLabel>Group</InputLabel>
                <Select
                  value={visualizationSelection.yGroup}
                  label="Group"
                  onChange={handleGroupChange("y")}
                >
                  <MenuItem value="">Same as Primary</MenuItem>
                  {availableGroups.map((group) => (
                    <MenuItem key={`group-${group}`} value={group}>
                      {group}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl fullWidth>
                <InputLabel>Sub-group (optional)</InputLabel>
                <Select
                  value={visualizationSelection.ySubGroup}
                  label="Sub-group (optional)"
                  onChange={handleSubGroupChange("y")}
                  disabled={
                    !visualizationSelection.yGroup ||
                    !availableSubGroups[visualizationSelection.yGroup]?.length
                  }
                >
                  <MenuItem value="">All Sub-groups</MenuItem>
                  {visualizationSelection.yGroup &&
                    availableSubGroups[visualizationSelection.yGroup]?.map(
                      (subGroup) => (
                        <MenuItem key={`y-${subGroup}`} value={subGroup}>
                          {subGroup}
                        </MenuItem>
                      ),
                    )}
                </Select>
              </FormControl>
            </Grid>
          </Grid>

          <Box sx={{ mt: 3 }}>
            <Typography variant="body2" color="text.secondary">
              The heatmap will show co-occurrence frequencies between terms in
              the selected groups. Darker blue indicates higher co-occurrence
              frequency. Click on any cell to see the source articles.
            </Typography>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setVisualizationDialogOpen(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              setVisualizationDialogOpen(false);
              generateVisualization();
            }}
            color="secondary"
            variant="contained"
            disabled={!visualizationSelection.xGroup}
          >
            Generate Heatmap
          </Button>
        </DialogActions>
      </Dialog>

      {/* Sankey Selection Dialog */}
      <Dialog
        open={sankeyDialogOpen}
        onClose={() => setSankeyDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle sx={{ color: "info.main" }}>
          <ShareIcon sx={{ mr: 1, verticalAlign: "middle" }} /> Configure Sankey
          Diagram
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 3 }}>
            Configure each stage independently - select groups and choose how to
            group terms within each stage.
          </DialogContentText>

          <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
            {sankeyStages
              .slice(0, selectedSankeyGroups.length)
              .map((stage, index) => (
                <Paper
                  key={index}
                  sx={{
                    p: 2,
                    bgcolor:
                      index % 2 === 0 ? "action.hover" : "background.paper",
                  }}
                >
                  <Typography
                    variant="subtitle1"
                    gutterBottom
                    sx={{ fontWeight: "bold", color: "info.main" }}
                  >
                    {stage}
                  </Typography>

                  <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
                    <FormControl sx={{ minWidth: 200 }} size="small">
                      <InputLabel>Group</InputLabel>
                      <Select
                        value={selectedSankeyGroups[index] || ""}
                        label="Group"
                        onChange={(e) =>
                          handleStageGroupChange(index, e.target.value)
                        }
                      >
                        <MenuItem value="">Select a group</MenuItem>
                        {availableGroups.map((group) => (
                          <MenuItem key={`${index}-${group}`} value={group}>
                            {group}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>

                    <FormControl sx={{ minWidth: 150 }} size="small">
                      <InputLabel>Group By</InputLabel>
                      <Select
                        value={stageGroupBy[index]}
                        label="Group By"
                        onChange={(e) =>
                          handleStageGroupByChange(
                            index,
                            e.target.value as "sub_group" | "tag",
                          )
                        }
                        disabled={!selectedSankeyGroups[index]}
                      >
                        <MenuItem value="sub_group">Sub Groups</MenuItem>
                        <MenuItem value="tag">Tags</MenuItem>
                      </Select>
                    </FormControl>

                    {sankeyStages.length > 2 && (
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => handleRemoveStage(index)}
                        sx={{ ml: "auto" }}
                      >
                        <RemoveIcon />
                      </IconButton>
                    )}
                  </Box>

                  {selectedSankeyGroups[index] && (
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ mt: 1, display: "block" }}
                    >
                      Will show{" "}
                      {stageGroupBy[index] === "sub_group"
                        ? "subgroups"
                        : "tags"}{" "}
                      from <strong>{selectedSankeyGroups[index]}</strong>
                    </Typography>
                  )}
                </Paper>
              ))}
          </Box>

          <Box sx={{ mt: 2, display: "flex", justifyContent: "center" }}>
            <Button
              startIcon={<AddIcon />}
              onClick={handleAddStage}
              disabled={sankeyStages.length >= 5}
              size="small"
            >
              Add Stage
            </Button>
          </Box>

          <Box sx={{ mt: 3 }}>
            <Typography variant="body2" color="text.secondary">
              <strong>How it works:</strong> The Sankey diagram will show flows
              between consecutive stages. For each stage, you can independently
              choose which group to display and whether to show its subgroups or
              tags. The flow width represents the number of co-occurrences
              between terms in those groupings.
            </Typography>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSankeyDialogOpen(false)}>Cancel</Button>
          <Button
            onClick={() => {
              setSankeyDialogOpen(false);
              generateSankeyData();
            }}
            color="info"
            variant="contained"
            disabled={selectedSankeyGroups.filter((g) => g).length < 2}
          >
            Generate Sankey
          </Button>
        </DialogActions>
      </Dialog>

      {/* Article Details Dialog */}
      <Dialog
        open={articleDialogOpen}
        onClose={() => setArticleDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle sx={{ color: "secondary.main" }}>
          <DescriptionIcon sx={{ mr: 1, verticalAlign: "middle" }} />
          Articles containing "{selectedTermPair?.term1}" and "
          {selectedTermPair?.term2}"
        </DialogTitle>
        <DialogContent>
          {selectedArticles.length ? (
            <Box sx={{ mt: 2 }}>
              <Typography variant="subtitle2" gutterBottom component="div">
                Found {selectedArticles.length} article
                {selectedArticles.length > 1 ? "s" : ""} with this
                co-occurrence:
              </Typography>
              <List>
                {selectedArticles.map((article, index) => (
                  <React.Fragment key={article.id}>
                    <ListItem
                      alignItems="flex-start"
                      sx={{
                        flexDirection: "column",
                        alignItems: "flex-start",
                        py: 2,
                      }}
                    >
                      <ListItemText
                        primary={
                          <Typography
                            variant="subtitle1"
                            sx={{ fontWeight: "bold", color: "primary.main" }}
                            component="div"
                          >
                            {article.title}
                          </Typography>
                        }
                        secondary={
                          <>
                            <Typography
                              component="span"
                              variant="body2"
                              color="text.primary"
                              sx={{ display: "block", mt: 0.5 }}
                            >
                              <strong>Authors:</strong> {article.authors}
                            </Typography>
                            <Typography
                              component="span"
                              variant="body2"
                              color="text.primary"
                              sx={{ display: "block" }}
                            >
                              <strong>Year:</strong> {article.year} |{" "}
                              <strong>Journal:</strong> {article.journal}
                            </Typography>
                            {article.context && (
                              <Typography
                                component="span"
                                variant="body2"
                                color="text.secondary"
                                sx={{
                                  display: "block",
                                  mt: 1,
                                  p: 1.5,
                                  bgcolor: "#f5f5f5",
                                  borderRadius: 1,
                                  fontStyle: "italic",
                                }}
                              >
                                "{article.context}"
                              </Typography>
                            )}
                          </>
                        }
                        disableTypography={false}
                      />
                    </ListItem>
                    {index < selectedArticles.length - 1 && (
                      <Divider component="li" />
                    )}
                  </React.Fragment>
                ))}
              </List>
            </Box>
          ) : (
            <Typography sx={{ py: 3, textAlign: "center" }} component="div">
              No articles found for this co-occurrence.
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setArticleDialogOpen(false)} color="secondary">
            Close
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteDialogOpen}
        onClose={() => !deleting && setDeleteDialogOpen(false)}
      >
        <DialogTitle sx={{ color: "error.main" }}>
          <WarningIcon sx={{ mr: 1, verticalAlign: "middle" }} /> Confirm Delete
          All
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            Delete ALL records from ALL tables? This cannot be undone.
          </DialogContentText>
          <TableContainer sx={{ mt: 2, maxHeight: 200 }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>
                    <strong>Table</strong>
                  </TableCell>
                  <TableCell align="right">
                    <strong>Records</strong>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {tables.map((t) => (
                  <TableRow key={t.name}>
                    <TableCell>{t.name}</TableCell>
                    <TableCell align="right">{t.row_count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <DialogContentText
            sx={{ mt: 2, fontStyle: "italic", color: "error.main" }}
          >
            Total: {tables.reduce((sum, t) => sum + t.row_count, 0)} records
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => setDeleteDialogOpen(false)}
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button
            onClick={handleDeleteAllRecords}
            color="error"
            variant="contained"
            disabled={deleting}
            startIcon={<DeleteIcon />}
          >
            {deleting ? "Deleting..." : "Delete All"}
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
};

export default HomePage;
