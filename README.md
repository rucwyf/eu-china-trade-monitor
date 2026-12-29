# 贸易防御观察 · 关税与法规

点击左侧目录切换栏目。电脑端可隐藏目录，移动端从左上角打开。离线使用请完整保留 site 目录。

## 法规

[美国法规](https://rucwyf.github.io/eu-china-trade-monitor/#laws-us)汇总 [GovInfo BILLSTATUS](https://www.govinfo.gov/bulkdata/BILLSTATUS) 当前国会两院法案、联合决议，以及 [RegInfo 统一监管议程](https://www.reginfo.gov/public/do/eAgendaXmlReport) 最新公布批次中的预备、拟议、最终规则制定和长期计划。国会进度是按行动文字、代码及文件版本归类的近似阶段。排除识别到的已成法和终止记录，仍可能有搁置提案。议程按批次更新，不能据此确认个别规则今天仍未完成。

[欧盟法规](https://rucwyf.github.io/eu-china-trade-monitor/#laws-eu)取自 [欧洲议会立法观察站](https://oeil.europarl.europa.eu/oeil/en/search?procedureStage=PROC_V)。按在办阶段检索，超过 500 条时按程序类型拆分，取普通、特别立法、授权及相关程序。未纳入单纯政治决议、议员豁免事项等。提出机构取自提案文件或程序类别，另列议会报告员及所属党团。颜色对党派大致分组，不代表具体议案倾向。机构和党派不详者不推测立场。

以上不覆盖州、成员国国内立法和登记册以外的行政措施。标题和行动保留原文。标题涉华筛选仅匹配 China、Chinese 或 PRC。每日独立检查三个来源，单一来源失败时尽量使用旧快照，并在网页提示。法规数据独立存放在 site/laws.json，首次打开法规时加载。

### 领域与历次投票

领域依据国会政策主题、欧盟主管委员会、主管机构和标题关键词标记，最多显示三项，便于查找科技、医保、国防、贸易等议题。标记不构成法律文本的完整主题分析。

美国以法案编号关联 [众议院书记员](https://clerk.house.gov/Votes)、[参议院点名记录](https://www.senate.gov/legislative/votes_new.htm)及[众议院规则委员会](https://rules.house.gov/legislation)。按正式程序关系及规则标题关联 H.Res.，分开显示规则报出、终止辩论动议、全院审议规则和法案表决。同一审议规则可涉及多个法案，统计不应跨案简单加总。议员党籍按表决当日记录。委员会只列多数党与少数党时保留原口径。部分行动仅有文字记载，缺失记录不代表未表决。

欧洲议会表决数据来自 [HowTheyVote.eu](https://howtheyvote.eu/data)，按在办程序号筛选并汇总党团，表决子集继续采用 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)，单项内容按 [DbCL 1.0](https://opendatacommons.org/licenses/dbcl/1-0/)。该子集可从 site/laws.json 中 epVotes.items 读取。仅在分组与总票数一致时显示党团小计。每周更新，不含欧盟理事会或成员国投票。

## 关税

[美国商品查询](https://rucwyf.github.io/eu-china-trade-monitor/#us) 覆盖 USITC 第 01–97 章十位税号。普通税率取 General 栏，技术转让 301 按中国清单匹配，强迫劳动 301 和部分行业附加税按第 99 章注释初筛。税号无法确定最终报关税负，条件排除、配额、企业和用途仍需核实。第 98 章及其他特殊情形未全量覆盖。税则变动页比较各版普通商品编码、一般税率和 9902、9903 条文，修订范围包括其他国家。重点措施卡片为人工选编。

双反征税令底表来自 [DutyTrade](https://www.dutytrade.com/tools/us-adcvd) 的美国商务部数据索引，历史底表通过 `python src/usa.py --refresh-baseline` 单独刷新。云端每日从 [Federal Register](https://www.federalregister.gov/) 收录带 A-570、C-570 案号的公告，并按标题补入新令及标记疑似撤销。无法根据标题自动判定部分撤销的范围。企业保证金率及征税令有效性请查阅原文。美国月度序列取自 [ETRX — US Effective Tariff Rate Index (ETRX-CN)](https://etrxindex.com/series/etrx-cn.html)，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 换算成百分比并绘图。月度自算税率见[综合税率](https://rucwyf.github.io/eu-china-trade-monitor/#rates)和[分商品](https://rucwyf.github.io/eu-china-trade-monitor/#goods)。按原产地中国大陆、HS 六位商品计算。美国采用 Census 消费进口额及计算税额，欧盟采用 Eurostat DS-045409 月度进口额及欧委会 TARIC 快照。欧盟常规情景将可匹配的自主暂停纳入，另列条件减免和双反高档压力测试。前五个月缺同期存档，按 2026 年 6 月快照及生效日期回推，可能遗漏已失效的条款。无法折算为从价税的记录从计税样本排除。跨市场估算采用 ECB EXR.M.USD.EUR.SP00.A 月平均汇率。

离线使用时，打开 site/index.html 后一次选中同目录下所有 JSON 文件。使用 GitHub Pages 时，网页会自动按需读取 JSON。页面不加载第三方脚本、字体或统计服务。点击案号所在行查看对应公告、企业税率与官方网址。CSV 导出当前筛选下的全部案件，每案一行。

顶部四个栏目分别为[美国对华](https://rucwyf.github.io/eu-china-trade-monitor/#us)、[欧盟对华](https://rucwyf.github.io/eu-china-trade-monitor/#cases)、[分商品](https://rucwyf.github.io/eu-china-trade-monitor/#goods)和[税率](https://rucwyf.github.io/eu-china-trade-monitor/#rates)。月度自算图支持同轴对比和分图查看，各线只显示数据可用的月份。中文品名表 hs-zh.json 由[香港政府统计处 2026 年货物协调制度中英文目录](https://www.censtatd.gov.hk/en/data/stat_report/product/B2XX0023/att/B2XX00232026XXXXB0100.csv)按前六位归并、转为简体并对常见品类作了简写。美国十位税号的中文列展示所属六位类别，具体规格以英文税则为准。

## 查看流程和统计

页面上方可切换案件进度、[统计分析](https://rucwyf.github.io/eu-china-trade-monitor/#analysis) 和 [双反流程](https://rucwyf.github.io/eu-china-trade-monitor/#guide)。统计页按每条历史公告的日期和阶段筛选，支持多选措施、进度和行业。时间分布、行业和进度图可在案件与事件之间切换。点击柱形或条形可核对匹配公告。统计页 CSV 每条程序事件一行。案件进度页仍按最新公告和当前程序状态筛选，每个案号一行。

流程页中位数按同一案号首次立案至相应首条公告的自然日差计算。日落复审单独统计，未观测到相应节点的案件不参与该行计算。历史耗时不代表个案法定期限。

## 更新和发布

GitHub Pages 需要在 Settings → Pages → Build and deployment 中选择 GitHub Actions。工作流在推送到 main 后发布已保存的数据，每天北京时间 07:17 和 09:43 计划检查全部数据，03:31 和 12:31 额外检查法规及表决，GitHub 排队可能导致延迟或漏跑。Actions → Update and publish → Run workflow 可手动刷新。公共仓库长期无活动可能暂停定时任务。

定时任务使用 GitHub 提供的令牌提交更新并发布 site 目录。无需模型服务、额外密钥或常开本地电脑。仓库规则须允许工作流向 main 提交，若启用了分支保护，请查看 Actions 日志。各市场独立刷新，失败时沿用对应的上次快照。个别详情或税率读取失败时，查看网页数据说明和 Actions 警告。北京时间 10 点后如今日仍未检查，页面会提示。

本地需安装 Python 3.11+ 和 curl。在项目目录执行以下命令。

```sh
python -m pip install -r requirements.txt
python -m unittest discover -s src
python src/usa.py
python src/flows.py
python src/laws.py
python src/update.py
```

只重建静态网页用 `python src/update.py --build-only`。全量回补缺失详情和未识别的法规用 `python src/update.py --backfill`，耗时较长。网页可直接复制到其他静态托管平台，构建输出目录填 `site`。其他平台如需和 GitHub 同步，可连接 main 分支。

## 数据口径与维护

- 2022 年至 2026-12-10 的历史程序事件按案件整理。自该日后读取[欧委会 TRON](https://tron.trade.ec.europa.eu/investigations/home) 的在查清单、年度公告和详情，在案号内按公告号去重。覆盖反倾销、反补贴、相关复审与涉及中国的反规避，排除退税调查、保障措施和单纯勘误。一个公告涉及多个案号时可对应多条事件。清单与终裁冲突时优先采用已公布的裁定。
- TRON 为公开网页所用接口，字段和可用性可能变化。新产品优先沿用已有中文分类，未匹配时使用英文原名。在 products.json 中补录英文名到中文名、行业的对应关系，已收录的译名可直接修订 cases.json。新公告的自动归类与间接涉华案件需定期复核。
- 通过[欧盟出版局](https://publications.europa.eu/)的 CELEX 资源读取英文法规，仅解析条文内的税率表或明确征税条款。原文见每个事件的 [EUR-Lex](https://eur-lex.europa.eu/) 链接。复杂历史条款另加说明。程序状态与征税状态分别判断，税率区间只反映该公告列出的中国企业，无法代替逐项核实产品、产地、附加码、价格承诺、豁免和后续修法。缺失值不表示零税率。
- 每日刷新在查案件、发生变化的案件及新法规。历史案件仅有部分编码和节点。复审案可能没有独立编码，立案不自动沿用原税率。公告翻译、跨案调整和非标准税表可能需要人工复核。数据源为公开资料，中文整理仅供研究参考。



### 政治人物和法规后续流程

- 人物名册入口为 #people-us 和 #people-eu。GitHub Actions 每天 01:43 UTC 触发的工作流尝试更新人物，失败时保留上次成功的 site/people.json。运行 python src/people.py 可手工同步。
- 美国名册基于众议院书记官、参议院、州长协会、UnitedStates/congress-legislators 和英文维基百科。欧洲履历与党籍维护在 src/europe.tsv，逐次比对欧委会名单和百科名册，变动须人工核查。议会委员会只含常设及其分委会。人物条目及来源链接见网页，维基百科改编内容按 CC BY-SA 4.0 提供。
- 表决对比只采用已收录的同院点名记录，姓名、州和党派匹配不唯一时跳过。地区或委员会交集不等于政治联盟。
- src/next.js 根据法定程序与最新阶段生成条件性说明，不给出未经证实的表决日期。使用 python -m unittest discover -s src 进行覆盖测试。


### 网页数据与来源

页面用按钮切换栏目，来源以纯文本网址展示，点击旁边的“复制链接”即可复制。浏览器禁止剪贴板访问时可手动复制选中的网址。

site 目录包含网页模板构建结果和 12 份 JSON 数据。catalog.json 存放固定来源、关税标签和分类。cases.json、us.json、flows.json 为关税及进口数据，构建时由根目录底稿生成。laws.json、people.json、techdata.json 分别为法规、人物和科技指标。holdings.json、stockhistory.json、trades.json、quotes.json、impact-prices.json 用于持仓、买卖与行情研究。Choice 私有数据仅供本机导入。

### 单文件发布

在 GitHub Pages 左侧目录点击“下载单文件版”，把下载的 index.html 直接上传至支持 HTML 和内嵌 JavaScript 的静态网站。也可用新版 Chrome 或 Edge 双击打开。文件内含打包时的全部 12 份公开数据，支持离线查询。其他网站上的副本需在数据更新后重新下载并替换。

运行 python src/update.py --build-only 会同步生成 site/portable/index.html。GitHub Actions 在每次构建时生成该文件，逐项比对解压数据后随 Pages 发布。生成文件无需提交到仓库。仅打包公开数据目录中的指定文件，私人 Choice 数据和本地账号不打包。
