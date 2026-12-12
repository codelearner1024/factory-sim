"use strict";
/* R96 · CONFIG.r26 子块：自原 core/config.js 单体字面量机械摘出，值逐字未改；
 * 构建时按原序紧随 base.js 合并回同一 CONFIG 对象（见 scripts/build.mjs PARTS）。 */
  /* ---- R26 打包轮参数（ESG 碳排/废水台账 + 产品组合建议，改这里） ----
   * esg.gridKgPerKwh：电网排放因子 0.5703 kg CO₂/kWh——生态环境部公布的 2021 年度
   * 全国电网平均排放因子（0.5703 t CO₂/MWh，全国平均口径，非区域电网因子）。
   * esg.steamKgPerKg：蒸汽排放因子 0.17 kg CO₂/kg 蒸汽——天然气锅炉折算：燃气排放
   * 56.1 kg CO₂/GJ × 每 kg 蒸汽耗热（蒸汽焓 2.76 MJ/kg ÷ 锅炉效率 92% ≈ 3.0 MJ）
   * ≈ 0.168，取 0.17（估算口径，换锅炉/燃料须同步改这里）。
   * esg.wasteFactor：CIP / 换产清洗用水的废水排放系数 0.95（少量蒸发与残留不排出）；
   * 废水只拆分清洗水（cipEvent / changeoverEvent 两事件，与既有用水同源），工艺水
   * 入产品不计废水——不新造任何水量。
   * mix：建议取近 days 天带分产品数据的日报归档打分，归档 < minDays 天或各产品
   * 产量 < minBottles 瓶如实报样本不足；weights 四分量权重（单瓶毛利 / 库龄周转 /
   * 库存水位 / 满意度贡献=分产品按时交付率）。 */
  CONFIG.r26 = {
    esg: { gridKgPerKwh: 0.5703, steamKgPerKg: 0.17, wasteFactor: 0.95 },
    mix: { days: 7, minDays: 2, minBottles: 500, weights: { margin: 0.5, turn: 0.2, stock: 0.15, sat: 0.15 } }
  };
