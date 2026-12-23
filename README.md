# 消失的冰原 · Vanishing Ice

[点击这里进入北极🧊](https://qqiiseven.github.io/polar-ice/)

可以和3D北极熊、小海豹、大鲸鱼互动哦～

🐻‍❄️ 🦭 🐳

## 复现

```sh
npm ci --ignore-scripts
npm run build
python3 -m pip install -r requirements.txt
python3 fetch.py
python3 build.py
python3 audit.py
python3 standalone.py
python3 -m http.server 8000 --directory site
```

## 数据及边界

- [NSIDC Sea Ice Index v4](https://nsidc.org/data/g02135/versions/4) 提供北半球九月月均范围、25 km 极地立体投影 TIFF 以及 Hudson-Extent 逐日表。选用 1979–2025 完整年。数值取官方表，球面采样按原网格及 Hughes 1980 椭球计算。底图来自 [Natural Earth](https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-land/) 和 [Natural Earth 1:50m 地形阴影](https://www.naturalearthdata.com/downloads/50m-raster-data/50m-shaded-relief/)。明暗用于强化地形。
- 去除 2 月 29 日，保留缺测，全年有缺测则不计算少冰日。逐日全湾范围严格小于历史冬季峰值的 20%、30% 或 40% 即计一天。这个统计量描述全湾环境。
- [COSEWIC 2018](https://www.canada.ca/en/environment-climate-change/services/species-risk-public-registry/cosewic-assessments-status-reports/polar-bear-2018.html) 和 [IUCN PBSG](https://www.iucn-pbsg.org/population-status/) 提供调查的点估计和区间。西部首年用重估值。
- [Crawford 等，CanWIN](https://canwin-datahub.ad.umanitoba.ca/data/dataset/cmip6-hudson-bay-sea-ice-thickness-phenology) 与 [Stroeve 等，2024](https://doi.org/10.1038/s43247-024-01430-7) 提供海冰厚度物候指标和研究背景。历史及 SSP5-8.5 模拟按 taglobal 的半开区间 [T−0.25,T+0.25) 分组。图上曲线是 IFP-BC、IFP-WM 均值，年历边界用 LRD-BC、FAD-BC。
