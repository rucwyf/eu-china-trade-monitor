# 欧盟对华双反进度表

直接打开 [site/index.html](site/index.html) 即可离线使用。页面不加载第三方脚本、字体或统计服务。点击案号所在行查看对应公告、企业税率与官方链接。CSV 导出当前筛选下的全部案件，每案一行。

## 查看流程和统计

页面上方可切换案件进度、[统计分析](https://rucwyf.github.io/eu-china-trade-monitor/#analysis) 和 [双反流程](https://rucwyf.github.io/eu-china-trade-monitor/#guide)。统计页按每条历史公告的日期和阶段筛选，支持多选措施、进度和行业。时间分布、行业和进度图可在案件与事件之间切换。点击柱形或条形可核对匹配公告。统计页 CSV 每条程序事件一行。案件进度页仍按最新公告和当前程序状态筛选，每个案号一行。

流程页中位数按同一案号首次立案至相应首条公告的自然日差计算。日落复审单独统计，未观测到相应节点的案件不参与该行计算。历史耗时不代表个案法定期限。

## 更新和发布

GitHub Pages 需要在 Settings → Pages → Build and deployment 中选择 GitHub Actions。工作流在推送到 main 后发布已保存的数据，每天北京时间 07:17 计划检查一次。GitHub 排队可能导致延迟。Actions → Update and publish → Run workflow 可手动刷新。公共仓库长期无活动可能暂停定时任务。

定时任务使用 GitHub 提供的令牌提交更新并发布 site 目录。无需模型服务、额外密钥或常开本地电脑。仓库规则须允许工作流向 main 提交，若启用了分支保护，请查看 Actions 日志。主数据源请求失败时任务停止，线上保留上次成功发布的页面。个别详情或税率读取失败时，查看网页数据说明和 Actions 警告。超过 3 天未更新时页面会提示。

本地需安装 Python 3.11+ 和 curl。在项目目录执行以下命令。

```sh
python -m pip install -r requirements.txt
python -m unittest discover -s src
python src/update.py
```

只重建静态网页用 `python src/update.py --build-only`。全量回补缺失详情和未识别的法规用 `python src/update.py --backfill`，耗时较长。网页可直接复制到其他静态托管平台，构建输出目录填 `site`。其他平台如需和 GitHub 同步，可连接 main 分支。

## 数据口径与维护

- 2022 年至 2026-12-10 的历史程序事件按案件整理。自该日后读取[欧委会 TRON](https://tron.trade.ec.europa.eu/investigations/home) 的在查清单、年度公告和详情，在案号内按公告号去重。覆盖反倾销、反补贴、相关复审与涉及中国的反规避，排除退税调查、保障措施和单纯勘误。一个公告涉及多个案号时可对应多条事件。清单与终裁冲突时优先采用已公布的裁定。
- TRON 为公开网页所用接口，字段和可用性可能变化。新产品优先沿用已有中文分类，未匹配时使用英文原名。在 products.json 中补录英文名到中文名、行业的对应关系，已收录的译名可直接修订 cases.json。新公告的自动归类与间接涉华案件需定期复核。
- 通过[欧盟出版局](https://publications.europa.eu/)的 CELEX 资源读取英文法规，仅解析条文内的税率表或明确征税条款。原文见每个事件的 [EUR-Lex](https://eur-lex.europa.eu/) 链接。复杂历史条款另加说明。程序状态与征税状态分别判断，税率区间只反映该公告列出的中国企业，无法代替逐项核实产品、产地、附加码、价格承诺、豁免和后续修法。缺失值不表示零税率。
- 每日刷新在查案件、发生变化的案件及新法规。历史案件仅有部分编码和节点。复审案可能没有独立编码，立案不自动沿用原税率。公告翻译、跨案调整和非标准税表可能需要人工复核。数据源为公开资料，中文整理仅供研究参考。

