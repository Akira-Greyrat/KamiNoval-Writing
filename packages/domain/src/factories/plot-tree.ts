import { createId } from "@kaminoval/common";

import {
  createDefaultPlotTreeStoryContract,
  type PlotTreeBeat,
  type PlotTreeData,
  type PlotTreeVolume,
} from "../models/plot-tree";

export function createDefaultPlotTreeData(): PlotTreeData {
  return {
    version: 1,
    volumes: [],
    acts: [],
    recommendationBatches: [],
    storyContract: createDefaultPlotTreeStoryContract(),
  };
}

export function createDefaultPlotTreeBeats(opening = ""): PlotTreeBeat[] {
  return [
    { id: createId("plot_beat"), label: "建置", content: opening },
    {
      id: createId("plot_beat"),
      label: "冲突",
      content: "人物遭遇阻力，目标因此变得更难达成。",
    },
    {
      id: createId("plot_beat"),
      label: "转折",
      content: "新的事实或选择改变人物原本的判断。",
    },
    {
      id: createId("plot_beat"),
      label: "高潮",
      content: "人物必须正面承担代价，作出不可逆的行动。",
    },
    {
      id: createId("plot_beat"),
      label: "收束",
      content: "留下当前行动的结果，并为下一幕保留新的压力。",
    },
  ];
}

export function createDefaultPlotTreeVolume(order: number): PlotTreeVolume {
  return {
    id: createId("plot_volume"),
    title: `第 ${order} 卷`,
    order,
  };
}
