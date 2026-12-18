# 消失的冰原 · Vanishing Ice

[正式站（上一版）](https://qqiiseven.github.io/polar-ice/) · [从 3D 地球开始](https://qqiiseven.github.io/polar-ice/#ice) · [海冰与动物](https://qqiiseven.github.io/polar-ice/#bear) · [升温实验](https://qqiiseven.github.io/polar-ice/#future)

北极熊要等多久，才能重回海冰？本项目把北极九月海冰图、哈德逊湾逐日记录、三种动物的栖息场景、两地北极熊调查和升温情景分开展示。使用 Three.js、Canvas、SVG 和 JavaScript，无需运行后端，也不依赖在线地图或 CDN。

## 交互导览

本分支 `feature/polar-3d` 保留大地球封面，增加独立的三维章节。解压三维版课程附件，打开 `site/index.html`，或直接打开单文件版 `极地生态世界-3D.html`。从封面点「进入 3D 世界」。所有交互都可以离线运行。上方的正式站链接仍指向旧版。

### 极地生态世界

1. 左右拖动海冰滑块，或按左侧播放键，观察冰块断开、水道变宽和海岸露出。开场是 68% 的手动试验。
2. 点动物或名字可近距离跟随，再点一次动物或用动作按钮互动。北极熊会抬爪、拍水，环斑海豹会挥前鳍、转身，白鲸会喷水雾。在「水下」跟随白鲸游过冰底，还能让它翻身。
3. 点「引路」后在附近选择一处冰面或水面，白鲸只能选水面。橙色光圈标出目标。距离读数按模型的水平移动累计，可以用它比较北极熊在不同冰况下的游泳路程。点击「全景」返回，拖动环绕，滚轮或双指缩放，Esc 退出影院视图。
4. 点「同步观测」选择年月日，试着比较 1979 年和 2025 年的 7 月 6 日。当天的全湾海冰范围分别为历史冬季峰值的 72.3% 和 23.2%。手动拖动或播放会退出同步。日历不含 2 月 29 日，缺测日不插值。

三维场景需要 WebGL 2，设备不支持时可通过提示前往动物图鉴。三种动物、冰块与海底用代码建模。观测控制的是全湾海冰范围相对冬季峰值的比例。动画在 15%、36%、56%、80% 附近切换状态。这些分界仅用于示意，局部地形、冰块分布、路线、游泳距离和动物动作均为模拟，不能据此推断真实个体行为或物种数量。

### 地球和图表

- 海冰观测。拖动或用方向键旋转，点击任意位置读取经纬度和当年冰况。回车键查询球面中心，加减键缩放，双击聚焦哈德逊湾。右侧可复位、放大视图或下载当前的海冰图。海浪环境音默认关闭。
- 冰况位置查询。打开「47 年冰频」，点球面上的海域或试试波弗特海、喀拉海北部和北极点。每根竖条对应一个九月，蓝色表示所在网格当月有冰。读数下方可以比较最初和最近十年，点击年份竖条即可切换全页的观测年。
- 时间轴。点击或拖动趋势曲线，按空格播放或暂停。开启年份对比并指定参考年，白色表示两年均有海冰，珊瑚橙表示仅对照年有冰，薄荷绿表示仅所选年有冰。面积数值来自官方月均序列，地图采用月度网格。二者的时间聚合顺序不同。
- [年份分析](https://qqiiseven.github.io/polar-ice/#analysis)。点击散点选中观测年，按住 Shift 点击可设为对照年。切换「看关联」和「看趋势」会改变横轴并重新计算皮尔逊相关系数和拟合直线。1987 和 1988 年有缺测，图中只取其余 45 年。两年下拉框可以选全部 47 年，缺失值留空。改变少冰阈值会同步更新日历和动物场景。
- [少冰日历](https://qqiiseven.github.io/polar-ice/#calendar)。切换 20%、30% 或 40% 的阈值，在日历和逐日曲线上定位日期。灰色代表缺测。
- [海冰与动物](https://qqiiseven.github.io/polar-ice/#bear)。切换北极熊、环斑海豹和白鲸。左右拖动海冰滑块，或点击四张缩略图，查看不同冰况下的活动。点击「播放退冰」自动从 100% 演示到 0%，再点一次可暂停。手动假设不会改变下方两年的观测值。按「恢复观测」或切换日期和年份，回到选定日期的记录。
- [同日对照](https://qqiiseven.github.io/polar-ice/#dayPair)。标题中的下拉菜单可切换物种，两幅画面上方可选不同年份。拖动日期或播放一年，看同一天的海湾冰况。也可按「逐年看这天」固定日期和左图，只让右图的观测年变化。橙线是对照年，蓝线是观测年，虚线标出少冰阈值。
- 种群调查。点选地图或地区按钮切换种群，再点击调查行查看估计和置信区间，并定位相应年份。南部 2011–12 年调查按结束年定位。地区选择与升温实验同步。
- [升温实验](https://qqiiseven.github.io/polar-ice/#future)。拖动滑块或点击折线选择温度组。蓝橙色年轮和两条年历带会更新，可在年轮上查看日历位置。这些时段根据模拟组平均的退冰日和结冰日展示。北极熊小图固定在 12 月 10 日，显示它与偏差校正模型平均结冰日相差多少天。插画不估计个体上岸或下海时间。

### 课堂演示建议

1. 在地球上选「47 年冰频」，查看波弗特海示例点，比较前后两个十年。
2. 进入「年份分析」，保持 30% 阈值，试试 2012 和 2025。2025 年北极九月海冰范围更大，哈德逊湾的少冰日却从 142 天增至 162 天。不同空间范围、不同时间窗口的指标不能相互替代。
3. 在「3D 生态」播放退冰，观察北极熊从守候猎物到游泳、上岸的变化。切换环斑海豹与白鲸，比较同一冰况下的活动空间。
4. 在「年份分析」点「首尾两年」和「对比动物场景」，选「夏初」。7 月 6 日，哈德逊湾海冰范围占历史冬季峰值的比例从 1979 年的 72.3% 降到 2025 年的 23.2%。点「逐年看这天」观察中间年份的波动。

## 复现

仓库仅跟踪源代码、工作流与网页场景插画。课程附件含原始资料、六次调查摘录及预构建的离线网页。重新构建需 Node.js 22、npm、Python 3.12、curl 以及 requirements.txt 中的依赖。使用附件复现时可以跳过下载步骤。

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

运行 `npm run build` 会把 `world/main.js`、其余建模模块和 Three.js 合并为 `site/ecosystem.js`。Three.js 的许可见 `site/three-license.txt`。`python3 standalone.py` 将构建后的网页、数据、样式、图片和脚本打包到 `deliver/极地生态世界-3D.html`。生成文件不纳入版本库。

从 GitHub 单独克隆时，下载脚本会自动从已发布页面读取六条调查摘录。也可以提前把附件中的 `data/surveys.json` 放在同一路径，或把对应 JSON 传给环境变量 `SURVEYS`。也可使用已发布页面控制台的 `JSON.stringify(window.POLAR.surveys)` 导出六条公开调查记录。键 42、41 分别是西部、南部。各行字段依次是调查年份、估计值、95% 区间下限和上限。GitHub Pages 在向 `project/polar-ice` 分支推送时从发布机构重新下载表格和栅格，读取同名仓库变量并仅部署 site。历史数据可能被机构订正，附件内保留了此次构建的输入。

运行 `npm test` 可检查三只动物在运动中的曲面法线和纹理接缝。安装 Node.js 和 Playwright 后，设置 CHROME 为 Chrome 可执行文件路径，创建 work 目录并执行 `node verify.cjs`。可用 TEST_URL 指向已包含三维章节的地址，默认检查离线页面。测试覆盖三维模型、海冰滑块、跟随与水下视角、观测同步、时间轴、动画、缺测、阈值、两个区域、情景联动、触摸交互和多种屏幕宽度。

## 数据及边界

- [NSIDC Sea Ice Index v4](https://nsidc.org/data/g02135/versions/4) 提供北半球九月月均范围、25 km 极地立体投影 TIFF 以及 Hudson-Extent 逐日表。选用 1979–2025 完整年。数值取官方表，球面采样按原网格及 Hughes 1980 椭球计算。底图来自 [Natural Earth](https://www.naturalearthdata.com/downloads/50m-physical-vectors/50m-land/) 和 [Natural Earth 1:50m 地形阴影](https://www.naturalearthdata.com/downloads/50m-raster-data/50m-shaded-relief/)。明暗用于强化地形，不能表示冰厚或海深。
- 去除 2 月 29 日，保留缺测，全年有缺测则不计算少冰日。逐日全湾范围严格小于历史冬季峰值的 20%、30% 或 40% 即计一天。这个统计量描述全湾环境，不能替代动物行为观测。
- [COSEWIC 2018](https://www.canada.ca/en/environment-climate-change/services/species-risk-public-registry/cosewic-assessments-status-reports/polar-bear-2018.html) 和 [IUCN PBSG](https://www.iucn-pbsg.org/population-status/) 提供调查的点估计和区间。西部首年用重估值。两地不插值，也不从海冰曲线外推种群。
- [Crawford 等，CanWIN](https://canwin-datahub.ad.umanitoba.ca/data/dataset/cmip6-hudson-bay-sea-ice-thickness-phenology) 与 [Stroeve 等，2024](https://doi.org/10.1038/s43247-024-01430-7) 提供海冰厚度物候指标和研究背景。历史及 SSP5-8.5 模拟按 taglobal 的半开区间 [T−0.25,T+0.25) 分组。图上曲线是 IFP-BC、IFP-WM 均值，年历边界用 LRD-BC、FAD-BC。两种集合汇总的差距不表示置信区间。下载的 SE 表为原资料配套文件，未参与计算。
- 各数据按原发布者条款使用。AI 参与选题完善、代码实现、文稿整理和场景图像生成。地球和各数据图均由观测、调查或模拟结果计算。

## 动物图鉴的四幅插画如何解读

滑块上的 100% 代表全湾记录中的海冰范围峰值。冰条显示相对大小，浮冰的位置和形状是示意。四种场景的切换边界是少冰阈值（默认 30%）、55% 和 80%。等于边界时取海冰较多的一档。边界是为交互而设的展示分组，没有对应的动物行为阈值。假设模式播放速度没有物理时间含义。缺测时不显示观测场景。

| 物种 | 海冰较多到较少时的四幅插画 | 解释与资料 |
| --- | --- | --- |
| 北极熊 | 守候猎物、跨越浮冰、游过海面、上岸等待 | 海冰为捕猎提供落脚点，冰面破碎会影响移动方式。[加拿大公园局](https://parks.canada.ca/pn-np/mb/wapusk/activ/camera)和 [Polar Bears International](https://polarbearsinternational.org/news-media/articles/how-do-polar-bears-use-sea-ice-to-travel/) |
| 环斑海豹 | 雪穴育幼、冰上换毛、浮出水面、水下游动 | 育幼和换毛还需要合适的季节、积雪和冰面。[NOAA Fisheries](https://www.fisheries.noaa.gov/species/ringed-seal) |
| 白鲸 | 寻找冰隙、穿行冰道、浮出换气、河口活动 | 白鲸依赖水面开口换气，西哈德逊湾的白鲸夏季常在河口聚集。[加拿大公园局](https://parks.canada.ca/pn-np/mb/wapusk/nature/faune-animals/marine)和[阿拉斯加渔猎局](https://www.awc.adfg.alaska.gov/index.cfm?adfg=beluga.printerfriendly) |

插画展示可能的栖息场景，不能由全湾冰量推断某只动物的活动、健康或种群数量。下方北极熊调查单独取自公开调查。模型里的 10 厘米冰厚指标也不能判定冰面能否承载北极熊。
