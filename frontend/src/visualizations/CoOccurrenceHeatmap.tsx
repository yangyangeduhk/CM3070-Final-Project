// frontend/src/visualizations/CoOccurrenceHeatmap.tsx
import React from "react";
import {
  Box, Paper, Typography, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Tooltip, Alert,
} from "@mui/material";

interface CoOccurrenceHeatmapProps {
  data: {
    row_terms: string[];
    col_terms: string[];
    matrix: number[][];
    co_occurrences: Array<{
      term1: string;
      term2: string;
      frequency: number;
      strength: number;
    }>;
  };
  xGroup?: string;
  yGroup?: string;
  onCellClick?: (rowTerm: string, colTerm: string) => void;
}

const CoOccurrenceHeatmap: React.FC<CoOccurrenceHeatmapProps> = ({
  data,
  xGroup,
  yGroup,
  onCellClick,
}) => {
  // Safely access data with defaults
  const rowTerms = data?.row_terms || [];
  const colTerms = data?.col_terms || [];
  const matrix = data?.matrix || [];

  // Handle empty data
  if (!data || !rowTerms.length || !colTerms.length || !matrix.length) {
    return (
      <Box sx={{ p: 3, textAlign: "center" }}>
        <Alert severity="info">No co-occurrence data available for the selected groups.</Alert>
      </Box>
    );
  }

  const isFewColumns = colTerms.length < 5;
  const isSingleColumn = colTerms.length === 1;

  // Get color based on co-occurrence frequency
  const getColorIntensity = (value: number) => {
    if (value === 0) return "#ffffff";
    const maxVal = Math.max(...matrix.flat());
    if (maxVal === 0) return "#ffffff";
    const intensity = value / maxVal;
    return `rgb(${135 + 120 * (1 - intensity)}, ${206 + 49 * (1 - intensity)}, ${235 + 20 * (1 - intensity)})`;
  };

  const handleCellClick = (rowTerm: string, colTerm: string, value: number) => {
    if (onCellClick && value > 0) onCellClick(rowTerm, colTerm);
  };

  // Column width calculations
  const getColumnWidth = () => {
    if (isSingleColumn) return { minWidth: 120, maxWidth: 200, width: 150 };
    if (isFewColumns) {
      const baseWidth = Math.max(60, Math.min(100, 600 / colTerms.length));
      return { minWidth: baseWidth, maxWidth: baseWidth * 1.5, width: baseWidth };
    }
    return { minWidth: 40, maxWidth: 60, width: 45 };
  };

  const getFirstColumnWidth = () => {
    if (isSingleColumn) return { minWidth: 80, maxWidth: 150, width: 150 };
    if (isFewColumns) return { minWidth: 80, maxWidth: 150, width: 150 };
    return { minWidth: 80, maxWidth: 200, width: 170 };
  };

  const columnWidth = getColumnWidth();
  const firstColumnWidth = getFirstColumnWidth();

  // Sticky cell styles
  const stickyCellSx = {
    bgcolor: "secondary.light",
    color: "white",
    fontWeight: "bold",
    position: "sticky",
    left: 0,
    zIndex: 5,
    minWidth: firstColumnWidth.minWidth,
    maxWidth: firstColumnWidth.maxWidth,
    width: firstColumnWidth.width,
    whiteSpace: "nowrap",
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    borderRight: '1px solid rgba(224, 224, 224, 1)',
    boxShadow: '2px 0 4px rgba(0,0,0,0.1)',
    py: 0.5,
    lineHeight: 1.2,
  };

  return (
    <Box sx={{ width: "100%", overflow: "auto" }}>
      <TableContainer component={Paper} sx={{ maxHeight: 900, maxWidth: "100%", overflow: "auto" }}>
        <Table size="small" stickyHeader sx={{ 
          tableLayout: 'fixed', 
          width: '100%',
          '& .MuiTableCell-root': { borderBottom: '1px solid rgba(224, 224, 224, 0.5)' }
        }}>
          <TableHead>
            <TableRow>
              <TableCell sx={{ ...stickyCellSx, zIndex: 10 }}>
                {xGroup || "Primary Group"} / {yGroup || "Secondary Group"}
              </TableCell>
              {colTerms.map((term, i) => (
                <TableCell key={`col-${i}`} sx={{
                  bgcolor: "secondary.light",
                  color: "white",
                  fontWeight: "bold",
                  ...columnWidth,
                  textAlign: "center",
                  padding: isFewColumns ? "16px 8px 8px 8px" : "16px 2px 8px 2px",
                  position: "relative",
                  height: "100px",
                  verticalAlign: "middle",
                  borderBottom: "none",
                }}>
                  <Box sx={{
                    position: "absolute",
                    top: "50%",
                    left: "50%",
                    transform: "translate(-50%, -50%) rotate(-75deg)",
                    whiteSpace: "nowrap",
                    fontSize: isFewColumns ? "0.8rem" : "0.7rem",
                    fontWeight: "bold",
                    color: "white",
                  }}>
                    {term}
                  </Box>
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {rowTerms.map((rowTerm, rowIdx) => (
              <TableRow key={`row-${rowIdx}`} sx={{ height: 'auto' }}>
                <TableCell sx={stickyCellSx} title={rowTerm}>{rowTerm}</TableCell>
                {colTerms.map((colTerm, colIdx) => {
                  const value = matrix[rowIdx]?.[colIdx] ?? 0;
                  const hasValue = value > 0;
                  const cellContent = (
                    <Box sx={{ 
                      p: isFewColumns ? 0.25 : 0.1,
                      fontSize: isFewColumns ? "0.7rem" : "0.6rem",
                      fontWeight: hasValue ? "bold" : "normal",
                      lineHeight: 1,
                    }}>
                      {hasValue ? value : "-"}
                    </Box>
                  );

                  return (
                    <TableCell
                      key={`cell-${rowIdx}-${colIdx}`}
                      onClick={() => handleCellClick(rowTerm, colTerm, value)}
                      sx={{
                        bgcolor: getColorIntensity(value),
                        textAlign: "center",
                        cursor: onCellClick && hasValue ? "pointer" : "default",
                        transition: "transform 0.2s",
                        padding: isFewColumns ? "4px 2px" : "2px 1px",
                        ...columnWidth,
                        lineHeight: 1.2,
                        fontSize: isFewColumns ? "0.75rem" : "0.65rem",
                        "&:hover": onCellClick && hasValue ? {
                          transform: "scale(1.1)",
                          boxShadow: 3,
                          zIndex: 15,
                          position: "relative",
                        } : {},
                      }}
                    >
                      {hasValue ? (
                        <Tooltip
                          title={
                            <Box>
                              <Typography variant="body2" sx={{ fontWeight: "bold" }}>
                                {rowTerm} ↔ {colTerm}
                              </Typography>
                              <Typography variant="body2" sx={{ mt: 1, fontStyle: "italic", fontSize: "0.7rem" }}>
                                Row: {xGroup} | Column: {yGroup}
                              </Typography>
                              {onCellClick && (
                                <Typography variant="body2" sx={{ mt: 1, color: "primary", fontSize: "0.7rem" }}>
                                  Click to view articles
                                </Typography>
                              )}
                            </Box>
                          }
                          arrow
                          placement="top"
                        >
                          {cellContent}
                        </Tooltip>
                      ) : cellContent}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <Box sx={{ mt: 2, display: 'flex', flexWrap: 'wrap', gap: 2, justifyContent: 'center' }}>
        <Typography variant="caption" color="text.secondary">
          <strong>Matrix Size:</strong> {rowTerms.length} rows × {colTerms.length} columns
        </Typography>
        <Typography variant="caption" color="text.secondary">
          <strong>Total Co-occurrences:</strong> {matrix.flat().reduce((a, b) => a + b, 0)}
        </Typography>
      </Box>
    </Box>
  );
};

export default CoOccurrenceHeatmap;