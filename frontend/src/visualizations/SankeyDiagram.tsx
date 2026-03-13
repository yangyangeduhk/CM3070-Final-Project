// frontend/src/visualizations/SankeyDiagram.tsx
import React, { useEffect, useRef, useState } from "react";
import {
  Box,
  Paper,
  Typography,
  Alert,
  Chip,
  CircularProgress,
} from "@mui/material";

// Declare the Plotly global
declare global {
  interface Window {
    Plotly: any;
  }
}

interface SankeyData {
  nodes: {
    label: string[];
    color?: string[];
    stage?: number[];
  };
  links: {
    source: number[];
    target: number[];
    value: number[];
    label?: string[];
  };
  stages: string[];
  stageGroupBy?: ("sub_group" | "tag")[];
}

interface SankeyDiagramProps {
  data: SankeyData | null;
  stages: string[];
  onStageChange?: (stageIndex: number, value: string) => void;
  onStageGroupByChange?: (
    stageIndex: number,
    value: "sub_group" | "tag",
  ) => void;
  availableGroups: string[];
  selectedStages: string[];
  stageGroupBy?: ("sub_group" | "tag")[];
}

const SankeyDiagram: React.FC<SankeyDiagramProps> = ({
  data,
  stages,
  onStageChange,
  onStageGroupByChange,
  availableGroups,
  selectedStages,
  stageGroupBy = [],
}) => {
  const chartRef = useRef<HTMLDivElement>(null);
  const [plotlyLoaded, setPlotlyLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Load Plotly
  useEffect(() => {
    if (!window.Plotly) {
      const script = document.createElement("script");
      script.src = "https://cdn.plot.ly/plotly-2.27.1.min.js";
      script.async = true;
      script.onload = () => {
        setPlotlyLoaded(true);
      };
      document.body.appendChild(script);

      return () => {
        document.body.removeChild(script);
      };
    } else {
      setPlotlyLoaded(true);
    }
  }, []);

  // Create/update plot when data changes
  useEffect(() => {
    const currentChartRef = chartRef.current;

    if (!plotlyLoaded || !currentChartRef || !data) {
      return;
    }

    if (!data.nodes || !data.nodes.label || data.nodes.label.length === 0) {
      return;
    }

    setIsLoading(true);

    const timeoutId = setTimeout(() => {
      createPlot(currentChartRef);
      setIsLoading(false);
    }, 100);

    function createPlot(container: HTMLDivElement) {
      if (!container || !data) return;

      // Cast container to any to access Plotly properties
      const plotlyContainer = container as any;

      // Generate colors for nodes based on their stage with variations within each stage
      const nodeColors = generateNodeColors(
        data.nodes.label.length,
        data.nodes.stage || [],
      );

      // Prepare link colors
      const linkColors = data.links.source.map(
        () => "rgba(180, 180, 180, 0.3)",
      );

      // Create customdata for nodes
      const nodeCustomData = data.nodes.label.map((label, index) => {
        const incomingFlow = data.links.target.reduce(
          (sum, target, i) =>
            target === index ? sum + data.links.value[i] : sum,
          0,
        );
        const outgoingFlow = data.links.source.reduce(
          (sum, source, i) =>
            source === index ? sum + data.links.value[i] : sum,
          0,
        );

        const stage = data.nodes.stage ? data.nodes.stage[index] : 0;
        const stageName = data.stages[stage] || `Stage ${stage + 1}`;

        return {
          label: label,
          incoming: incomingFlow,
          outgoing: outgoingFlow,
          total: incomingFlow + outgoingFlow,
          stage: stageName,
          index: index,
        };
      });

      const trace = {
        type: "sankey",
        orientation: "h",
        arrangement: "snap",
        node: {
          label: data.nodes.label,
          color: nodeColors,
          pad: 20,
          thickness: 20,
          line: {
            color: "black",
            width: 0.5,
          },
          customdata: nodeCustomData,
          hovertemplate:
            "<b>%{customdata.label}</b><br>" +
            "Stage: %{customdata.stage}<br>" +
            "Incoming: %{customdata.incoming}<br>" +
            "Outgoing: %{customdata.outgoing}<br>" +
            "Total: %{customdata.total}<extra></extra>",
        },
        link: {
          source: data.links.source,
          target: data.links.target,
          value: data.links.value,
          label: data.links.label || [],
          color: linkColors,
          hoverinfo: "all",
          hovertemplate:
            "<b>%{label}</b><br>Co-occurrences: %{value}<extra></extra>",
        },
      };

      // Calculate dynamic height based on number of nodes
      const nodeCount = data.nodes.label.length;
      const calculatedHeight = Math.min(600, Math.max(350, nodeCount * 30));

      const layout = {

        font: {
          family: "Arial, sans-serif",
          size: 11,
          color: "#333",
        },
        width: Math.min(1100, window.innerWidth - 20),
        height: calculatedHeight,
        margin: {
          t: 50,
          l: 20,
          r: 20,
          b: 40,
        },
        paper_bgcolor: "white",
        plot_bgcolor: "white",
        hovermode: "closest",
        hoverdistance: 150,
        spikedistance: 1000,
      };

      const config = {
        responsive: true,
        displaylogo: false,
        modeBarButtonsToRemove: [
          "lasso2d",
          "select2d",
          "zoomIn2d",
          "zoomOut2d",
          "autoScale2d",
          "resetScale2d",
        ],
        toImageButtonOptions: {
          format: "png" as const,
          filename: "sankey_diagram",
          height: calculatedHeight,
          width: Math.min(1100, window.innerWidth - 80),
        },
      };

      try {
        window.Plotly.purge(container);
      } catch (e) {
        console.log("Purge error:", e);
      }

      window.Plotly.newPlot(container, [trace], layout, config);

      // Custom hover effect
      plotlyContainer.on("plotly_hover", (eventData: any) => {
        if (!eventData.points || eventData.points.length === 0) return;

        const point = eventData.points[0];

        const newLinkColors: string[] = [];
        const newNodeColors: string[] = [];

        // Initialize all links to very faint
        for (let i = 0; i < data.links.source.length; i++) {
          newLinkColors.push("rgba(180, 180, 180, 0.1)");
        }

        // Track which nodes should be highlighted
        const activeNodes = new Set<number>();

        if (point.dataIndex !== undefined) {
          // Link hover
          const linkIndex = point.dataIndex;
          const sourceNode = data.links.source[linkIndex];
          const targetNode = data.links.target[linkIndex];

          activeNodes.add(sourceNode);
          activeNodes.add(targetNode);

          // Highlight this link
          newLinkColors[linkIndex] = "rgba(100, 150, 255, 0.9)";

          // Find all links connected to these nodes
          data.links.source.forEach((src, i) => {
            const tgt = data.links.target[i];
            if (
              i !== linkIndex &&
              (src === sourceNode ||
                src === targetNode ||
                tgt === sourceNode ||
                tgt === targetNode)
            ) {
              newLinkColors[i] = "rgba(150, 150, 150, 0.5)";
              activeNodes.add(src);
              activeNodes.add(tgt);
            }
          });
        } else if (point.pointNumber !== undefined) {
          // Node hover
          const nodeIndex = point.pointNumber;
          activeNodes.add(nodeIndex);

          // Find all links connected to this node
          data.links.source.forEach((src, i) => {
            const tgt = data.links.target[i];
            if (src === nodeIndex || tgt === nodeIndex) {
              newLinkColors[i] = "rgba(150, 150, 150, 0.6)";
              activeNodes.add(src);
              activeNodes.add(tgt);
            }
          });
        }

        // Create new node colors
        for (let i = 0; i < data.nodes.label.length; i++) {
          if (activeNodes.has(i)) {
            newNodeColors.push(nodeColors[i]); // Full color for active nodes
          } else {
            // Faded version for inactive nodes
            const color = nodeColors[i];
            if (color && color.startsWith("hsl")) {
              newNodeColors.push(
                color.replace("hsl", "hsla").replace(")", ", 0.2)"),
              );
            } else {
              newNodeColors.push("rgba(200, 200, 200, 0.2)");
            }
          }
        }

        // Apply updates
        window.Plotly.restyle(container, {
          "node.color": [newNodeColors],
          "link.color": [newLinkColors],
        });
      });

      plotlyContainer.on("plotly_unhover", () => {
        // Reset to default
        window.Plotly.restyle(container, {
          "node.color": [nodeColors],
          "link.color": [
            data.links.source.map(() => "rgba(180, 180, 180, 0.3)"),
          ],
        });
      });
    }

    return () => {
      clearTimeout(timeoutId);
      if (currentChartRef && window.Plotly) {
        try {
          window.Plotly.purge(currentChartRef);
        } catch (e) {
          console.log("Cleanup purge error:", e);
        }
      }
    };
  }, [data, plotlyLoaded]);

  // Handle window resize
  useEffect(() => {
    const handleResize = () => {
      if (chartRef.current && window.Plotly && data) {
        try {
          window.Plotly.relayout(chartRef.current, {
            width: Math.min(1100, window.innerWidth - 80),
          });
        } catch (e) {
          console.log("Resize error:", e);
        }
      }
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [data]);

  // Helper function to generate node colors with variations within each stage
  const generateNodeColors = (count: number, stages: number[]): string[] => {
    // Base colors for each stage
    const stageBaseColors = [
      { h: 210, s: 80, l: 55 }, // Blue for stage 1
      { h: 30, s: 85, l: 60 }, // Orange for stage 2
      { h: 120, s: 70, l: 50 }, // Green for stage 3
      { h: 0, s: 80, l: 60 }, // Red for stage 4
      { h: 270, s: 70, l: 65 }, // Purple for stage 5
    ];

    const colors: string[] = [];

    // Group nodes by stage
    const stageIndices: Record<number, number[]> = {};
    stages.forEach((stage, idx) => {
      if (!stageIndices[stage]) stageIndices[stage] = [];
      stageIndices[stage].push(idx);
    });

    // Generate variations for each stage
    Object.entries(stageIndices).forEach(([stageStr, indices]) => {
      const stage = parseInt(stageStr);
      const baseColor = stageBaseColors[stage % stageBaseColors.length];

      indices.forEach((nodeIdx, i) => {
        const hueShift = i % 3 === 0 ? 5 : i % 3 === 1 ? -5 : 0;
        const hue = Math.min(360, Math.max(0, baseColor.h + hueShift));
        const lightnessVariation = (i / indices.length) * 25 - 12;
        const lightness = Math.min(
          75,
          Math.max(35, baseColor.l + lightnessVariation),
        );
        const saturationVariation = (i % 4) * 5 - 7;
        const saturation = Math.min(
          90,
          Math.max(60, baseColor.s + saturationVariation),
        );

        colors[nodeIdx] = `hsl(${hue}, ${saturation}%, ${lightness}%)`;
      });
    });

    return colors;
  };

  const totalFlow = data?.links?.value?.reduce((a, b) => a + b, 0) || 0;

  return (
    <Box sx={{ width: "100%" }}>
      {!data ? (
        <Alert severity="info" sx={{ fontSize: "0.95rem", py: 1.5 }}>
          No Sankey data available. Configure stages above and generate the
          diagram.
        </Alert>
      ) : !data.nodes || data.nodes.label.length === 0 ? (
        <Alert severity="warning" sx={{ fontSize: "0.95rem", py: 1.5 }}>
          No connections found between the selected groups. Try different
          combinations.
        </Alert>
      ) : (
        <Paper sx={{ p: 1, overflow: "auto", position: "relative" }}>
          {isLoading && (
            <Box
              sx={{
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: "translate(-50%, -50%)",
                zIndex: 1,
              }}
            >
              <CircularProgress size={40} />
            </Box>
          )}
          <div
            ref={chartRef}
            style={{
              width: "100%",
              minHeight: "350px",
              height: "auto",
              opacity: isLoading ? 0.5 : 1,
            }}
          />
        </Paper>
      )}

      {data && data.nodes && data.nodes.label.length > 0 && (
        <Box
          sx={{ mt: 1.5, display: "flex", flexDirection: "column", gap: 1.5 }}
        >
          <Box
            sx={{
              display: "flex",
              flexWrap: "wrap",
              gap: 1.5,
              alignItems: "center",
            }}
          >
            <Typography variant="body2" color="text.secondary">
              <strong>Total Flow:</strong> {totalFlow} co-occurrences
            </Typography>
            <Chip
              label={`${data.nodes.label.length} nodes`}
              size="small"
              variant="outlined"
              sx={{ height: 24, fontSize: "0.8rem" }}
            />
            <Chip
              label={`${data.links.source.length} connections`}
              size="small"
              variant="outlined"
              sx={{ height: 24, fontSize: "0.8rem" }}
            />

            {data.stages && data.stages.length > 0 && (
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                {data.stages.map((stage, index) => {
                  // Get the grouping method for this stage (default to 'sub_group' if not available)
                  const groupMethod =
                    data.stageGroupBy && data.stageGroupBy[index]
                      ? data.stageGroupBy[index]
                      : "sub_group";

                  // Format the display text
                  const displayText =
                    groupMethod === "sub_group"
                      ? `${stage} (subgroups)`
                      : `${stage} (tags)`;

                  return (
                    <Chip
                      key={index}
                      label={displayText}
                      size="small"
                      color="info"
                      variant="outlined"
                      sx={{ height: 24, fontSize: "0.8rem" }}
                    />
                  );
                })}
              </Box>
            )}

            {/* <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontStyle: "italic" }}
            >
              Hover over nodes or links to highlight connections. Active nodes
              remain colorful while others fade.
            </Typography> */}
          </Box>
        </Box>
      )}
    </Box>
  );
};

export default SankeyDiagram;
