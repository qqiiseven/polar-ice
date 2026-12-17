# 消失的冰原 · Vanishing Ice

[打开交互作品](https://qqiiseven.github.io/polar-ice/) · [从 3D 地球开始](https://qqiiseven.github.io/polar-ice/#ice) · [升温实验](https://qqiiseven.github.io/polar-ice/#future)

北极熊要等多久，才能重回海冰？本项目把北极九月海冰图、哈德逊湾逐日记录、两地北极熊调查和升温情景分开展示。使用原生 Canvas、SVG 和 JavaScript，无需运行后端，也不依赖在线地图或 CDN。

## 交互导览

解压课程附件后打开 `site/index.html`，或进入 [线上作品](https://qqiiseven.github.io/polar-ice/)。所有交互都可以离线运行。

- 海冰观测。拖动或用方向键旋转，点击任意位置读取经纬度和当年冰况。回车键查询球面中心，加减键缩放，双击聚焦哈德逊湾。右侧可复位、放大视图或下载当前的海冰图。海浪环境音默认关闭。
- 时间轴。点击或拖动趋势曲线，按空格播放或暂停。开启年份对比并指定参考年，白色表示两年均有海冰，珊瑚橙表示仅对照年有冰，薄荷绿表示仅所选年有冰。面积数值来自官方月均序列，地图采用月度网格。二者的时间聚合顺序不同。
- [少冰日历](https://qqiiseven.github.io/polar-ice/#calendar)。切换 20%、30% 或 40% 的阈值，在日历和逐日曲线上定位日期。灰色代表缺测。
- [种群调查](https://qqiiseven.github.io/polar-ice/#bear)。点选地图或地区按钮切换种群，再点击调查行查看估计和置信区间。地区选择与升温实验同步。
- [升温实验](https://qqiiseven.github.io/polar-ice/#future)。拖动滑块或点击折线选择温度组。蓝橙色年轮和两条年历带会更新，可在年轮上查看日历位置。这些时段根据模拟组平均的退冰日和结冰日展示。

## 复现

仓库仅跟踪源代码、工作流与网页场景插画。课程附件含原始资料、六次调查摘录及预构建的离线网页。需 Python 3.12、curl 以及 requirements.txt 中的依赖。使用附件复现时可以跳过下载步骤。

```sh
python3 -m pip install -r requirements.txt
python3 fetch.py
python3 build.py
python3 audit.py
python3 -m http.server 8000 --directory site
```

从 GitHub 单独克隆时，下载脚本会自动从已发布页面读取六条调查摘录。也可以提前把附件中的 `data/surveys.json` 放在同一路径，或把对应 JSON 传给环境变量 `SURVEYS`。也可使用已发布页面控制台的 `JSON.stringify(window.POLAR.surveys)` 导出六条公开调查记录。键 42、41 分别是西部、南部。各行字段依次是调查年份、估计值、95% 区间下限和上限。GitHub Pages 在项目分支推送时从发布机构重新下载表格和栅格，读取同名仓库变量并仅部署 site。历史数据可能被机构订正，附件内保留了此次构建的输入。

安装 Node.js 和 Playwright 后，设置 CHROME 为 Chrome 可执行文件路径，创建 work 目录并执行 `node verify.cjs`。可用 TEST_URL 指向线上地址，默认检查离线页面。测试覆盖时间轴、动画、缺测、阈值、两个区域、情景联动、触摸交互和多种屏幕宽度。

## 数据及边界

- [NSIDC Sea Ice Index v4](https://nsidc.org/data/g02135/versions/4) 提供北半球九月月均范围、25 km 极地立体投影 TIFF 以及 Hudson-Extent 逐日表。选用 1979–2025 完整年。数值取官方表，球面采样按原网格及 Hughes 1980 椭球计算。底图来自 [Natural Earth](https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-land/) 和 [Natural Earth 1:50m 地形阴影](https://www.naturalearthdata.com/downloads/50m-raster-data/50m-shaded-relief/)。明暗用于强化地形，不能表示冰厚或海深。
- 去除 2 月 29 日，保留缺测，全年有缺测则不计算少冰日。逐日全湾范围严格小于历史冬季峰值的 20%、30% 或 40% 即计一天。这个统计量描述全湾环境，不能替代动物行为观测。
- [COSEWIC 2018](https://www.canada.ca/en/environment-climate-change/services/species-risk-public-registry/cosewic-assessments-status-reports/polar-bear-2018.html) 和 [IUCN PBSG](https://www.iucn-pbsg.org/population-status/) 提供调查的点估计和区间。西部首年用重估值。两地不插值，也不从海冰曲线外推种群。
- [Crawford 等，CanWIN](https://canwin-datahub.ad.umanitoba.ca/data/dataset/cmip6-hudson-bay-sea-ice-thickness-phenology) 与 [Stroeve 等，2024](https://doi.org/10.1038/s43247-024-01430-7) 提供海冰厚度物候指标和研究背景。历史及 SSP5-8.5 模拟按 taglobal 的半开区间 [T−0.25,T+0.25) 分组。图上曲线是 IFP-BC、IFP-WM 均值，年历边界用 LRD-BC、FAD-BC。两种集合汇总的差距不表示置信区间。下载的 SE 表为原资料配套文件，未参与计算。
- 各数据按原发布者条款使用。AI 参与选题完善、代码实现、文稿整理和场景图像生成。地球和各图表由数据计算，场景图像仅作网页背景。
