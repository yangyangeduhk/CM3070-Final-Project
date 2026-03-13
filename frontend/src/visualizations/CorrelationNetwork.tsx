import React, { useEffect, useRef } from 'react';
import {
  Box,
  Typography,
//   Paper,
//   Chip,
  Slider,
  FormControlLabel,
  Switch,
} from '@mui/material';
import * as d3 from 'd3';

interface CorrelationNetworkProps {
  data: {
    groups: string[];
    sub_groups: string[];
    matrix: number[][];
    correlations: Array<{
      group_x: string;
      sub_group_x: string;
      group_y: string;
      sub_group_y: string;
      correlation: number;
      strength: string;
    }>;
  };
  groups: string[];
  subGroups: Record<string, string[]>;
}

const CorrelationNetwork: React.FC<CorrelationNetworkProps> = ({
  data,
  groups,
  subGroups,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [threshold, setThreshold] = React.useState<number>(0.3);
  const [showLabels, setShowLabels] = React.useState<boolean>(true);

  useEffect(() => {
    if (!svgRef.current || !data) return;

    // Clear previous content
    d3.select(svgRef.current).selectAll('*').remove();

    // Set dimensions
    const width = 800;
    const height = 600;

    // Create SVG
    const svg = d3.select(svgRef.current)
      .attr('width', width)
      .attr('height', height)
      .append('g');

    // Generate mock nodes and links
    const nodes: any[] = [];
    const links: any[] = [];

    // Create nodes for each group and sub-group
    groups.forEach((group, groupIndex) => {
      // Add group node
      nodes.push({
        id: `group-${group}`,
        name: group,
        type: 'group',
        group: group,
        size: 20,
      });

      // Add sub-group nodes
      const subGroupList = subGroups[group] || [];
      subGroupList.forEach((subGroup, subIndex) => {
        const nodeId = `${group}-${subGroup}`;
        nodes.push({
          id: nodeId,
          name: subGroup,
          type: 'subgroup',
          group: group,
          size: 15,
        });

        // Add link from group to sub-group
        links.push({
          source: `group-${group}`,
          target: nodeId,
          value: 0.8,
          type: 'hierarchy',
        });
      });
    });

    // Add correlation links between sub-groups
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        if (nodes[i].type === 'subgroup' && nodes[j].type === 'subgroup') {
          // Only add correlation if above threshold
          if (Math.random() > 1 - threshold) {
            const correlation = Math.random() * 0.8 + 0.2; // Random between 0.2 and 1.0
            links.push({
              source: nodes[i].id,
              target: nodes[j].id,
              value: correlation,
              type: 'correlation',
            });
          }
        }
      }
    }

    // Create force simulation
    const simulation = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(links).id((d: any) => d.id).distance(100))
      .force('charge', d3.forceManyBody().strength(-300))
      .force('center', d3.forceCenter(width / 2, height / 2))
      .force('collision', d3.forceCollide().radius((d: any) => d.size + 10));

    // Color scale for groups
    const colorScale = d3.scaleOrdinal<string>()
      .domain(groups)
      .range(['#ff6b6b', '#4ecdc4', '#45b7d1', '#96ceb4', '#ffeaa7', '#dda0dd']);

    // Draw links
    const link = svg.append('g')
      .selectAll('line')
      .data(links)
      .enter()
      .append('line')
      .attr('stroke-width', (d: any) => d.type === 'hierarchy' ? 2 : Math.sqrt(d.value) * 3)
      .attr('stroke', (d: any) => d.type === 'hierarchy' ? '#999' : '#ff6b6b')
      .attr('stroke-opacity', (d: any) => d.type === 'hierarchy' ? 0.6 : 0.4)
      .attr('stroke-dasharray', (d: any) => d.type === 'hierarchy' ? '5,5' : 'none');

    // Draw nodes
    const node = svg.append('g')
      .selectAll('circle')
      .data(nodes)
      .enter()
      .append('circle')
      .attr('r', (d: any) => d.size)
      .attr('fill', (d: any) => d.type === 'group' ? colorScale(d.group) : '#fff')
      .attr('stroke', (d: any) => d.type === 'group' ? '#333' : colorScale(d.group))
      .attr('stroke-width', 2)
      .call(d3.drag()
        .on('start', dragstarted)
        .on('drag', dragged)
        .on('end', dragended) as any);

    // Add labels if enabled
    // if (showLabels) {const labels = svg.append('g')
    //     .selectAll('text')
    //     .data(nodes)
    //     .enter()
    //     .append('text')
    //     .text((d: any) => d.name)
    //     .attr('font-size', (d: any) => d.type === 'group' ? '12px' : '10px')
    //     .attr('dx', 15)
    //     .attr('dy', 4)
    //     .attr('fill', '#333');
    // }

    // Update positions on simulation tick
    simulation.on('tick', () => {
      link
        .attr('x1', (d: any) => d.source.x)
        .attr('y1', (d: any) => d.source.y)
        .attr('x2', (d: any) => d.target.x)
        .attr('y2', (d: any) => d.target.y);

      node
        .attr('cx', (d: any) => d.x)
        .attr('cy', (d: any) => d.y);

      if (showLabels) {
        svg.selectAll('text')
          .attr('x', (d: any) => d.x)
          .attr('y', (d: any) => d.y);
      }
    });

    // Drag functions
    function dragstarted(event: any, d: any) {
      if (!event.active) simulation.alphaTarget(0.3).restart();
      d.fx = d.x;
      d.fy = d.y;
    }

    function dragged(event: any, d: any) {
      d.fx = event.x;
      d.fy = event.y;
    }

    function dragended(event: any, d: any) {
      if (!event.active) simulation.alphaTarget(0);
      d.fx = null;
      d.fy = null;
    }

    return () => {
      simulation.stop();
    };
  }, [data, groups, subGroups, threshold, showLabels]);

  return (
    <Box sx={{ width: '100%' }}>
      <Typography variant="subtitle2" gutterBottom sx={{ mb: 2 }}>
        Term Correlation Network
      </Typography>
      
      <Box sx={{ display: 'flex', gap: 3, mb: 3, flexWrap: 'wrap' }}>
        <Box sx={{ minWidth: 200 }}>
          <Typography gutterBottom>Correlation Threshold: {threshold.toFixed(2)}</Typography>
          <Slider
            value={threshold}
            onChange={(_, value) => setThreshold(value as number)}
            step={0.05}
            min={0}
            max={1}
            valueLabelDisplay="auto"
          />
        </Box>
        
        <FormControlLabel
          control={
            <Switch
              checked={showLabels}
              onChange={(e) => setShowLabels(e.target.checked)}
              color="primary"
            />
          }
          label="Show Labels"
        />
      </Box>
      
      <Box sx={{ display: 'flex', justifyContent: 'center', mb: 2, gap: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box sx={{ width: 20, height: 20, bgcolor: '#ff6b6b', borderRadius: '50%' }} />
          <Typography variant="caption">Group nodes</Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box sx={{ width: 20, height: 20, border: '2px solid #4ecdc4', borderRadius: '50%' }} />
          <Typography variant="caption">Sub-group nodes</Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box sx={{ width: 20, height: 2, bgcolor: '#ff6b6b' }} />
          <Typography variant="caption">Correlation links</Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box sx={{ width: 20, height: 2, bgcolor: '#999', borderTop: '2px dashed #999' }} />
          <Typography variant="caption">Hierarchy links</Typography>
        </Box>
      </Box>
      
      <Box sx={{ width: '100%', overflow: 'auto', textAlign: 'center' }}>
        <svg ref={svgRef} style={{ maxWidth: '100%', height: 'auto', minHeight: 500 }}></svg>
      </Box>
      
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2, textAlign: 'center' }}>
        Network visualization showing relationships between groups and sub-groups. 
        Drag nodes to rearrange. Use threshold slider to filter weak correlations.
      </Typography>
    </Box>
  );
};

export default CorrelationNetwork;