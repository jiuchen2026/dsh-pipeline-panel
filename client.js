window.__ModuleLoader__.load({
  id: 'dsh-pipeline-panel',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef } = React;

    /* ================================================================
     * 配置区：想定制自己的流水线，改这一段就够了。
     * - stations：看板的列（key 别和其他列重复；第一列是起点，最后一列算交付）。
     *   userHint 是给用户简报页看的一句话（"现在：……"）。
     * - checklists：按单子类型给的自检清单，「common」组人人都有。
     * - assistantName：简报页文案里 AI 的称呼。
     * ================================================================ */
    const CONFIG_ZH = {
      assistantName: '助手',      stations: [
        { key: 'req', name: '需求站', color: '#3b82f6', hint: '把想法填成规格表——点右上「＋ 新需求单」从这里开始', userHint: '在把需求捶成规格表' },
        { key: 'draft', name: '雏形站', color: '#8b5cf6', hint: '照骨架把第一版做出来——把卡片拖到这里', userHint: '在做第一版' },
        { key: 'test', name: '自测站', color: '#f59e0b', hint: '点开卡片，验收标准和自检清单逐条勾', userHint: '在逐条测试验收' },
        { key: 'fix', name: '修改站', color: '#ec4899', hint: '试用后有问题？拖到这里，只改被点的地方', userHint: '在按你的意见改' },
        { key: 'done', name: '归档站', color: '#10b981', hint: '全勾完拖进来，补文档留备份——这一单就算交了', userHint: '已完成，文档备好了' },
      ],
      checklists: {
        common: [
          '在干净环境能跑起来（换个目录、换个输入试试）',
          '报错消息是人话：说清哪里错了、用户能干什么',
          '写死的路径只出现在「确实该写死」的地方',
          '改旧文件前留了 .bak-日期 备份',
          '需求单里每条验收标准都实际跑过一遍',
          '测试产物放临时目录，不污染工作区',
        ],
        'python脚本': [
          '开头一两行交代：吃什么参数、产出什么',
          '数据（字典、清单）集中在靠前位置，逻辑在后',
          '失败出口用 SystemExit("人话消息")，不留裸 traceback',
          '在真实控制台直接跑过一遍，中文输出不乱码',
        ],
        '运维脚本': [
          '文档里有对应一行：谁、几点、干什么、怎么重建',
          '幂等：重复跑一遍不会把事情搞坏',
          '巡检类默认只报异常，不刷屏',
        ],
        'dsh插件': [
          'dsh-plugin.json 字段齐全，dsh plugin add 装得上',
          '用户可见文案进 locale，不在代码里写死',
          '动真实世界的动作默认答案是「不」，先授权后动作',
          'README 按文案规范写：一句话定位、卖点列表、边界',
        ],
        'web应用': [
          '双击打开即用，不联网、不装东西',
          '界面文案说人话，报错不甩英文堆栈',
          '数据有导出/导入通道，不锁死在页面里',
        ],
      },
      typesOrder: ['python脚本', '运维脚本', 'dsh插件', 'web应用'],
    };

    const CONFIG_EN = {
      assistantName: 'the assistant',
      stations: [
        { key: 'req', name: 'Intake', color: '#3b82f6', hint: 'Turn the idea into a spec — start with "＋ New card" at the top right', userHint: 'is turning your request into a spec' },
        { key: 'draft', name: 'Draft', color: '#8b5cf6', hint: 'Build the first version — drag the card here', userHint: 'is building the first version' },
        { key: 'test', name: 'Verify', color: '#f59e0b', hint: 'Open the card and tick the acceptance items one by one', userHint: 'is verifying against the checklist' },
        { key: 'fix', name: 'Revise', color: '#ec4899', hint: 'Found an issue in use? Drag it here — only what you pointed at gets changed', userHint: 'is revising per your feedback' },
        { key: 'done', name: 'Shipped', color: '#10b981', hint: 'All ticked, docs written — this one is delivered', userHint: 'is done and documented' },
      ],
      checklists: {
        common: [
          'Runs in a clean environment (different directory, different input)',
          'Error messages are human-readable: what broke, what to do next',
          'Hard-coded paths only where they truly belong',
          'Old files get a .bak-date backup before editing',
          'Every acceptance criterion was actually run once',
          'Test artifacts go to temp dirs, not the workspace',
        ],
        'Python script': [
          'First lines say what it eats and what it produces',
          'Data (dicts, lists) sits up top, logic below',
          'Failure exits via SystemExit("human message"), no bare traceback',
          'Actually run in a real console once',
        ],
        'Ops script': [
          'Documented: who, when, what, how to rebuild',
          'Idempotent: running it twice breaks nothing',
          'Inspection jobs report only anomalies, no spam',
        ],
        'DSH plugin': [
          'dsh-plugin.json fields complete; dsh plugin add installs it',
          'User-visible strings live in locale, not hard-coded',
          'Real-world actions default to "no": authorize first, act later',
          'README follows the format: one-line pitch, selling points, limits',
        ],
        'Web app': [
          'Double-click to run: no network, no installs',
          'UI copy is human; errors are not raw stack traces',
          'Data has an export/import path, never locked in the page',
        ],
      },
      typesOrder: ['Python script', 'Ops script', 'DSH plugin', 'Web app'],
    };

    /* ---------- 文案字典（界面固定文案；站点/清单属于内容，走 CONFIG） ---------- */
    const T = {
      zh: {
        title: '流水线看板', sidebarLabel: '流水线看板',
        newCard: '＋ 新需求单', exportData: '导出数据', importData: '导入数据',
        toWorkbench: '工作台（AI 操作）', toBrief: '回到简报页',
        banner1: '流水线怎么走，三步：',
        bannerSteps: ['① 一句话提需求，点「生成需求文字」发给助手', '② 助手建卡并自己把卡一站一站往前推（带 AI 标签的卡）', '③ 你在「等你拍板」里答问题，交付后在成品库拿工具'],
        bannerClose: '知道了 ✕', bannerCloseTitle: '关掉这条引导',
        hello1: '这条流水线是助手做东西用的。你只管三件事：', hello2: '提需求 → 看进展 → 给意见', hello3: '，捶规格、写代码、跑测试都是助手的活。',
        askTitle: '想造个什么工具？一句话就开工', askPlaceholder: '比如：帮我每天把周报模板填好',
        askBtn: '生成需求文字，发给助手', askTip: '生成后点「复制」粘到对话里；直接在对话里说也行', copy: '复制',
        inProgress: '流水线上（点开看详情、顺手给意见）', noneActive: '— 流水线空转中，有想法就往上丢 —',
        shipped: '已交付 · ', shippedSuffix: ' 件，随时拿去用', noCards: '— 还没有单子 —',
        questionsWaiting: ' 个问题等你', type: '类型：', path: '落盘位置：', now: '现在：',
        nowDone: '，直接拿去用，有问题随时说。', nowWip: '，做好了会在这页更新。', outputs: '它吐什么：',
        asksYou: '（答完生成文字发它）：', ask: '问：', sendAnswers: '把答案发给助手', skipNote: '没答的问题会跳过',
        feedbackAsk: '想提意见？', feedbackHint: '写两句，生成文字发给助手：', genFeedback: '生成意见文字', feedbackTip: '生成后点「复制」，粘到对话里发给助手',
        collapser: '▸ ', expander: '▾ ',
        copied: '复制好了，粘到对话里发给助手', copyFailed: '复制没成——手动选中文字复制吧',
        needEmpty: '先写一句想做什么', needHeader: '【{name}·工具需求】\n想做什么：', needTail: '\n其余（类型、落盘位置、输入输出、验收标准、边界）由助手在需求站按模板补齐。',
        ansHeader: '【{name}·工具问答】\n关于「{goal}」：\n', ansEmpty: '先把答案写上', fbEmpty: '先写一句意见吧',
        fbHeader: '【{name}·工具反馈】\n关于「{goal}」：\n',
        drawerCollapse: '收起 ✕', pushTo: '推到', pushTitle: '推进到',
        youAreAt: '这一单走到', atFinal: '了；交付完成，随时拿去用，有新想法就在上面提新单。', atWip: '了；往下勾就是自测，勾完把它拖到下一站。',
        specSection: '需求单', specType: '类型', date: '日期', input: '输入', output: '输出', edge: '边界',
        acceptSection: '验收标准（逐条跑）', questionsSection: '要问用户的问题（攒着统一问，不用问的先往下推）',
        noQuestions: '还没有要问的', questionPlaceholder: '遇到要用户拍板的事，先记一条', addQuestion: '＋ 记一条',
        delQuestion: '这条不用问了', delRow: '删掉这条', checklistSection: '自检清单',
        aiTag: 'AI', aiNotes: '助手留言', boardSynced: '看板刚被 AI 更新过，已按远端同步',
        newTitle: '新需求单（第 1 站）', goalLabel: '一句话目标', goalPlaceholder: '做什么、给谁用',
        typeLabel: '工具类型', pathLabel: '落盘位置', pathPlaceholder: 'D:\\...\\xxx.py',
        inputLabel: '输入（工具吃什么）', outputLabel: '输出（工具吐什么）',
        acceptLabel: '验收标准（1–5 条，写得能逐条验证）', addRow: '＋ 加一条',
        edgeLabel: '边界（不做什么）', saveCard: '落进需求站', cancelCard: '先不建',
        goalEmpty: '一句话目标先落下来，别的慢慢补', saved: '单子落进需求站了——往后拖着它一站一站走',
        importConfirm: '导入会覆盖面板里现有的全部单子（含已交付），确定换吗？\n保险起见可以先点「导出数据」留一份。',
        imported: '导入好了，共 ', importedSuffix: ' 单', importBad: '这份文件读不出来——要本面板导出的 JSON 才行', importMissing: '缺 items',
        questionEmpty: '先把问题写上', countCards: ' 单',
        demoTag: '示例',
        firstTitle: '开张前先定一件事',
        firstHint: '先放三张示例单子看看样子，或者白纸开张——单子随时能加能删。',
        firstDemo: '用示例看看', firstBlank: '空白开始',
        firstDemoLoaded: '示例单子放好了，点开看看，不合意就删', firstBlankLoaded: '空看板，右上「＋ 新需求单」开第一单',
        gateBlocked: '验收项没勾完，单子不许归档——勾完再推',
        archFolded: ' 单已归档 · 点开展开', archUnfold: '收起归档', archFold: '点此收起归档',
        peek: '详情 ▸', delCardTitle: '删掉这一单', delCard: '删除', delCardDone: '删掉了——后悔还来得及', undo: '撤销',
        shelfBtn: '成品库', shelfTitle: '成品库——做过的工具都在这儿', shelfEmpty: '归档站还空着，交付一单它就会出现在这儿',
        shelfUsePlaceholder: '这个工具怎么用、代码在哪、注意什么，一句话', shelfRegister: '登记用法', shelfSaveUse: '保存用法',
        shelfSpawn: '再来一单', shelfSpawned: '新单开好了，在需求站', shelfNoPath: '没登记产物路径', shelfFrom: '派生自', basedOnLabel: '基于', shelfDerived: n => '派生 ' + n + ' 单',
        testsSection: '质检记录', testsEmpty: '还没测过——跑一把记一条', testPlaceholder: '跑了什么、结果如何，一句话', testAdd: '记一条',
        testEmpty: '写点测试内容再记', testPassTitle: '通过', testFailTitle: '没过',
        tplApply: '套用模板清单',
        doingPlaceholder: '正在做什么（一句话，空着就不显示）', doingBtn: '更新', doingSaved: '已更新「正在做」',
        recurrenceLabel: '重复周期',
        journeySection: '旅程', journeyEmpty: '还没挪过窝',
        depsSection: '前置依赖', depsEmpty: '没有前置卡，想推就推', depsPick: '选择前置卡…', depsAdd: '挂上', depsOnly: '就这一张卡，挂不了依赖', depsPending: '（在等它）', delDep: '摘掉依赖',
        unvSection: '未验证清单', unvEmpty: '没有待验证的点', unvPlaceholder: '还没验证的点，一条一个', unvAdd: '加上', delUnv: '删掉这条',
        waiveLabel: '清单没勾完也要推？填个理由放行一次', waiveBtn: '放行推进', waiveNeedReason: '放行要写理由，哪怕是「活很小不用管」',
        tplGroup: '提炼出的检查项', extractBtn: '把没过的提炼进模板', extractDone: '提炼了 {n} 条进「{type}」模板', extractEmpty: '没有新的「没过」记录可提炼',
        asksSection: '待拍板的问题', askDefault: '我的倾向：', askLean: '我的倾向：', askDismiss: '忽略',
        pendingTitle: '等你拍板', pendingHint: '拿不准的事助手不会猜默认——先把别的推完，攒到这里一起问。点选项或自己写，回一次就行。', pendingNone: '眼下不用你拍板，助手在往前走。',
        pendingCount: ' 个待你拍板', pendingYour: '你的回答…（例：按选项一，再顺手加个导出按钮）', pendingReply: '生成拍板回复', pendingEmpty: '还没有填答案', pendingHeader: '【{name}·拍板回复】\n', pendingAbout: '关于「{goal}」', pendingAnswered: '已答', pendingTip: '答完点「生成拍板回复」复制到对话里发给助手',
        pendingProgress: '当前进度：', pendingDoing: '正在做：', pendingAcc: '验收 ',
        sendToAssistant: '发给助手', sending: '发送中…', sendOk: '已发给助手，他接着干', sendFail: '没发出去：',
        sendNoSvc: '找不到会话服务，先点复制吧', sendNoSession: '没找到当前会话（先打开对话再看板）', sendNoScope: '当前会话还没就绪，稍后再试', sendNoConv: '会话还没准备好，稍后再试',
        sendToLabel: '发给：', sendToCurrent: '按负责会话', sendToRunning: '运行中', sendToTip: '挑一个会话就整条发过去；不挑就按每张卡的负责会话分别发',
        uzPass: '验收通过，归档', uzReject: '有意见，发回负责会话', ownerLabel: '负责会话：', reopen: '返工（打回需求站）', reworked: '已打回需求站，重新排上', sendNeed: '直发给助手', progressLabel: '最新进展：',
        logTitle: '最近改动 · ', logSuffix: ' 条', logHint: '助手动了什么，这里都记着（最新在前）', logEmpty: '还没有改动记录',
        syncSaving: '保存中…', syncSaved: '已保存', syncFail: '⚠ 没存上，点这里重试', syncFailedTip: '改动先留在本机，宿主没收到',
        boardMerged: '看板刚被改过，本地修改已合并', shelfCopyUse: '复制用法',
        bannerLede: '你提需求、看进展、答拍板；建卡、推进、自测、修都是助手的活。',
        notePlaceholder: '补一条进展备注…', noteAdd: '记', noteEmpty: '写点内容再记', delNote: '删掉备注', noNotes: '还没有备注',
        searchPh: '搜单子——目标、id、类型、路径、负责人都行',
        stallSuffix: ' 天没动',
        stalled: '停滞中', stalledTitle: n => n + ' 分钟没动', capStalled: ' 张停滞中',
        depBlocked: n => '等前置 ' + n + ' 张', depReady: '前置就绪', depChainLabel: '前置链路（含间接）',
        timelineTitle: '最近动态 · 24 小时', timelineHint: '过去 24 小时里发生的推进（最新在前）', timelineEmpty: '过去 24 小时没有动静',
        waitingFor: '等待前置：{cards}', depsBlocked: '前置还没归档：{cards}', waivedPush: '例外放行，推过去了', recurringNote: '例行单（{r}）：{g}',
        logPush: (goal, st) => '推进「' + goal + '」 → ' + st, logPass: goal => '验收归档「' + goal + '」', logReopen: goal => '返工「' + goal + '」', logAnswer: (goal, ans) => '拍板「' + goal + '」：' + ans,
        capActive: ' 张进行中', capStall: '停滞', capAccept: ' 项验收已勾', capShipped: ' 单已交付',
        dockTitle: '流水线',
        filesSection: '交付档案（产物与改动文件）', productLabel: '产物用法', productNone: '还没登记用法——成品库里补一句',
        filesEmpty: '还没登记改动文件', filePh: '改动文件路径，如 lib\\index.js', fileNotePh: '一句话说明（可选）',
        fileAdd: '＋ 登记文件', delFile: '删掉这条', newFile: '', testsBrief: '质检记录：',
        bySession: '按会话看在途 · ', bySessionHint: '哪个会话手里压着几张卡，一眼看清', ownerNone: '未认领', bySessionEmpty: '没有在途的单子',
        // 示例单子（首次打开时的演示数据）
        seed: [
          { goal: '每天自动把周报模板填好，替代手敲复制粘贴', type: 'python脚本', path: 'scripts/weekly-report.py',
            input: '周报模板路径、本周工作记录（txt 或命令行参数）。', output: '填好的周报文件，落在同目录带日期后缀。',
            accept: ['模板占位符全部被替换', '没有工作记录的日期留空不报错', '输出文件名带当天日期'], edge: '不改模板本身；不做邮件发送。' },
          { goal: '一键备份指定目录，防手滑删文件', type: '运维脚本', path: 'scripts/backup.py',
            input: '目录列表、保留天数（默认 7）、--dry-run。', output: '逐行打印备份与清理动作，结尾汇总；dry-run 只报不删。',
            accept: ['超期备份被清并打印落点', '新鲜备份保留', 'dry-run 不真删', '重复跑一遍幂等'], edge: '只碰自己生成的备份后缀文件。' },
          { goal: '把这个流水线看板装成侧边栏插件', type: 'dsh插件', path: 'plugins/pipeline-panel',
            input: '已有的看板页面（看板 + 用户简报双视图）。', output: '装进 DSH 的插件：侧边栏入口 + 中央面板。',
            accept: ['插件包字段齐全装得上', '侧边栏点开显示面板', '双视图可用', '数据增删改查不丢'], edge: '数据存浏览器本地，不做云同步。' },
        ],
      },
      en: {
        title: 'Pipeline Board', sidebarLabel: 'Pipeline Board',
        newCard: '＋ New card', exportData: 'Export', importData: 'Import',
        toWorkbench: 'Workbench (AI)', toBrief: 'Back to brief',
        banner1: 'How the line runs, three steps: ',
        bannerSteps: ['① Describe the tool in one sentence and send the generated request to the assistant', '② The assistant creates the card and pushes it station by station (cards tagged AI)', '③ Answer "Decisions waiting on you" and grab the tool from the Shelf when shipped'],
        bannerClose: 'Got it ✕', bannerCloseTitle: 'Dismiss this hint',
        hello1: 'This pipeline is how the assistant builds things. You only handle three things: ', hello2: 'request → watch → feedback', hello3: '. Spec-writing, coding and testing are the assistant\'s job.',
        askTitle: 'What should get built? One sentence starts it', askPlaceholder: 'e.g. fill my weekly report template every day',
        askBtn: 'Generate request text for the assistant', askTip: 'Click "Copy" and paste it into the chat; saying it directly works too', copy: 'Copy',
        inProgress: 'On the line (open for details and feedback)', noneActive: '— the pipeline is idling; drop an idea above —',
        shipped: 'Shipped · ', shippedSuffix: ' item(s), ready to use', noCards: '— no cards yet —',
        questionsWaiting: ' question(s) for you', type: 'Type: ', path: 'Location: ', now: 'Now: ',
        nowDone: ' — take it as is, feedback is welcome anytime.', nowWip: ' — this page updates as it progresses.', outputs: 'It produces: ',
        asksYou: ' (answer, then generate text to send):', ask: 'Q: ', sendAnswers: 'Send answers to the assistant', skipNote: 'Unanswered ones are skipped',
        feedbackAsk: 'Feedback? ', feedbackHint: 'Write a line or two, generate text for the assistant:', genFeedback: 'Generate feedback text', feedbackTip: 'Click "Copy" and paste it into the chat',
        collapser: '▸ ', expander: '▾ ',
        copied: 'Copied — paste it into the chat', copyFailed: 'Copy failed — select the text manually',
        needEmpty: 'Write one sentence first', needHeader: '【{name} · Request】\nWhat to build: ', needTail: '\nThe rest (type, location, input/output, acceptance, limits) is filled in at the Intake station.',
        ansHeader: '【{name} · Q&A】\nAbout "{goal}":\n', ansEmpty: 'Write the answers first', fbEmpty: 'Write a line first',
        fbHeader: '【{name} · Feedback】\nAbout "{goal}":\n',
        drawerCollapse: 'Close ✕', pushTo: 'Push to ', pushTitle: 'Advance to ',
        youAreAt: 'This card is at ', atFinal: '; delivered. New ideas? File a new card above.', atWip: '; tick below, then drag it to the next station.',
        specSection: 'Spec', specType: 'Type', date: 'Date', input: 'Input', output: 'Output', edge: 'Limits',
        acceptSection: 'Acceptance (run each item)', questionsSection: 'Questions for you (batch them; keep pushing what needs no answer)',
        noQuestions: 'Nothing to ask yet', questionPlaceholder: 'Something the user must decide? Note it here', addQuestion: '＋ Add',
        delQuestion: 'No longer needed', delRow: 'Remove', checklistSection: 'Checklist',
        aiTag: 'AI', aiNotes: 'Assistant notes', boardSynced: 'Board was updated by the AI — synced from remote',
        newTitle: 'New card (station 1)', goalLabel: 'One-line goal', goalPlaceholder: 'What, for whom',
        typeLabel: 'Type', pathLabel: 'Location', pathPlaceholder: 'D:\\...\\xxx.py',
        inputLabel: 'Input (what it eats)', outputLabel: 'Output (what it produces)',
        acceptLabel: 'Acceptance (1–5 items, each checkable)', addRow: '＋ Add',
        edgeLabel: 'Limits (what it does NOT do)', saveCard: 'Drop into Intake', cancelCard: 'Not now',
        goalEmpty: 'Land the one-line goal first; the rest can wait', saved: 'Card dropped into Intake — drag it station by station from here',
        importConfirm: 'Importing replaces ALL existing cards (including shipped). Continue?\nTip: click "Export" first to keep a copy.',
        imported: 'Imported, ', importedSuffix: ' card(s)', importBad: 'Unreadable — this panel only imports its own exported JSON', importMissing: 'missing items',
        questionEmpty: 'Write the question first', countCards: ' cards',
        demoTag: 'Demo',
        firstTitle: 'One decision before we start',
        firstHint: 'Load three demo cards to see the look, or start blank — cards can be added or removed anytime.',
        firstDemo: 'Load demo cards', firstBlank: 'Start blank',
        firstDemoLoaded: 'Demo cards loaded — open one, delete anytime', firstBlankLoaded: 'Empty board — "＋ New card" at the top right starts the first one',
        gateBlocked: 'Acceptance items unticked — no shipping until they are all ticked',
        archFolded: ' archived — click to expand', archUnfold: 'Fold away', archFold: 'Click to fold',
        peek: 'Details ▸', delCardTitle: 'Delete this card', delCard: 'Delete', delCardDone: 'Deleted — undo while it lasts', undo: 'Undo',
        shelfBtn: 'Shelf', shelfTitle: 'Product Shelf — every tool you shipped', shelfEmpty: 'Nothing archived yet — ship a card and it lands here',
        shelfUsePlaceholder: 'How to use it, where the code lives, what to watch out for', shelfRegister: 'Add usage note', shelfSaveUse: 'Save note',
        shelfSpawn: 'Spawn again', shelfSpawned: 'New card created in the first station', shelfNoPath: 'No artifact path recorded', shelfFrom: 'Spawned from', basedOnLabel: 'Based on', shelfDerived: n => n + ' spawned',
        testsSection: 'Test log', testsEmpty: 'No tests yet — run one and log it', testPlaceholder: 'What was tested and how it went', testAdd: 'Log it',
        testEmpty: 'Write what you tested first', testPassTitle: 'Passed', testFailTitle: 'Failed',
        tplApply: 'Apply template checklist',
        doingPlaceholder: 'What are you doing now (one line, empty = hidden)', doingBtn: 'Update', doingSaved: 'Doing updated',
        recurrenceLabel: 'Repeats',
        journeySection: 'Journey', journeyEmpty: 'Not moved yet',
        depsSection: 'Dependencies', depsEmpty: 'No dependencies — push freely', depsPick: 'Pick a card…', depsAdd: 'Add', depsOnly: 'Only one card on the board', depsPending: ' (waiting)', delDep: 'Remove dependency',
        unvSection: 'Unverified', unvEmpty: 'Nothing unverified', unvPlaceholder: 'A point not yet verified', unvAdd: 'Add', delUnv: 'Remove',
        waiveLabel: 'Push anyway? Write a reason to waive once', waiveBtn: 'Waive & push', waiveNeedReason: 'A reason is required to waive',
        tplGroup: 'Distilled checks', extractBtn: 'Distill failures into template', extractDone: 'Distilled {n} into the "{type}" template', extractEmpty: 'No new failed tests to distill',
        asksSection: 'Decisions waiting on you', askDefault: 'My lean: ', askLean: 'My lean: ', askDismiss: 'Dismiss',
        pendingTitle: 'Decisions waiting on you', pendingHint: "The assistant won't guess defaults — it pushes on what it can and batches these here. Pick an option or write your own, then reply once.", pendingNone: 'Nothing needs your call right now — the assistant is moving ahead.',
        pendingCount: ' decision(s) waiting', pendingYour: 'Your answer… (e.g. option 1, plus an export button)', pendingReply: 'Generate decision reply', pendingEmpty: 'No answers yet', pendingHeader: '【{name} · Decisions】\n', pendingAbout: 'About "{goal}"', pendingAnswered: 'Answered', pendingTip: 'Click "Generate decision reply", copy it, and send it to the assistant',
        pendingProgress: 'Now: ', pendingDoing: 'Working on: ', pendingAcc: 'checks ',
        sendToAssistant: 'Send to assistant', sending: 'Sending…', sendOk: 'Sent to the assistant', sendFail: 'Not sent: ',
        sendNoSvc: 'Session service unavailable — use Copy for now', sendNoSession: 'No current session (open a conversation first)', sendNoScope: 'Current session not ready, try again in a moment', sendNoConv: 'Conversation not ready, try again in a moment',
        sendToLabel: 'Send to: ', sendToCurrent: 'Owner sessions', sendToRunning: 'running', sendToTip: 'Pick a session to send the whole reply; leave it to send to each card owner',
        uzPass: 'Accept & archive', uzReject: 'Needs work → send to owner', ownerLabel: 'Owner session: ', reopen: 'Reopen (back to Intake)', reworked: 'Reopened at the first station', sendNeed: 'Send directly', progressLabel: 'Latest: ',
        logTitle: 'Recent changes · ', logSuffix: '', logHint: 'What the assistant did, newest first', logEmpty: 'No changes yet',
        syncSaving: 'Saving…', syncSaved: 'Saved', syncFail: '⚠ Not saved — click to retry', syncFailedTip: 'Changes stay on this device; the host did not receive them',
        boardMerged: 'Board changed elsewhere — local edits merged', shelfCopyUse: 'Copy usage',
        bannerLede: 'You request, watch, and decide; cards, pushing, testing and fixing are the assistant\'s job.',
        notePlaceholder: 'Add a progress note…', noteAdd: 'Add', noteEmpty: 'Write something first', delNote: 'Remove note', noNotes: 'No notes yet',
        searchPh: 'Search cards — goal, id, type, path, or owner',
        stallSuffix: 'd stalled',
        stalled: 'Stalled', stalledTitle: n => n + ' min idle', capStalled: ' stalled',
        depBlocked: n => 'Waiting on ' + n, depReady: 'Deps ready', depChainLabel: 'Dependency chain (incl. indirect)',
        timelineTitle: 'Recent activity · 24h', timelineHint: 'What moved in the last 24 hours (newest first)', timelineEmpty: 'Nothing happened in the last 24 hours',
        waitingFor: 'Waiting on: {cards}', depsBlocked: 'Blocked by: {cards}', waivedPush: 'Waived and pushed', recurringNote: 'Recurring ({r}): {g}',
        logPush: (goal, st) => 'Pushed "' + goal + '" → ' + st, logPass: goal => 'Accepted & archived "' + goal + '"', logReopen: goal => 'Reopened "' + goal + '"', logAnswer: (goal, ans) => 'Decision "' + goal + '": ' + ans,
        capActive: ' active', capStall: 'stalled', capAccept: ' checks done', capShipped: ' shipped',
        dockTitle: 'Pipeline',
        filesSection: 'Delivery dossier (product & touched files)', productLabel: 'Product usage', productNone: 'No usage note yet — add one in the shelf',
        filesEmpty: 'No touched files registered', filePh: 'Touched file path, e.g. lib\\index.js', fileNotePh: 'One-line note (optional)',
        fileAdd: '＋ Add file', delFile: 'Remove this entry', newFile: '', testsBrief: 'Test records: ',
        bySession: 'In-flight by session · ', bySessionHint: 'Which session is holding how many cards, at a glance', ownerNone: 'unclaimed', bySessionEmpty: 'No cards in flight',
        seed: [
          { goal: 'Fill the weekly report template automatically every day', type: 'Python script', path: 'scripts/weekly-report.py',
            input: 'Template path and this week\'s work log (txt or CLI args).', output: 'Filled report file with a date suffix, same directory.',
            accept: ['All template placeholders replaced', 'Missing log days stay blank without errors', 'Output filename carries today\'s date'], edge: 'Never edits the template; no email sending.' },
          { goal: 'One-shot backup of chosen directories against accidental deletes', type: 'Ops script', path: 'scripts/backup.py',
            input: 'Directory list, retention days (default 7), --dry-run.', output: 'Per-line printout of backup/cleanup actions; dry-run reports only.',
            accept: ['Expired backups removed and logged', 'Fresh backups kept', 'dry-run deletes nothing', 'Second run is idempotent'], edge: 'Only touches files with its own backup suffix.' },
          { goal: 'Package this pipeline board as a sidebar plugin', type: 'DSH plugin', path: 'plugins/pipeline-panel',
            input: 'The existing board page (workbench + user brief views).', output: 'A DSH plugin: sidebar entry + central panel.',
            accept: ['Package fields complete and installable', 'Sidebar opens the panel', 'Both views work', 'CRUD on data never loses cards'], edge: 'Data lives in localStorage; no cloud sync.' },
        ],
      },
    };

    /* ---------- 数据 ---------- */
    function seed(cfg) {
      const d = '2026-12-26';
      return { items: cfg.seed.map((s, i) => ({
        id: 's' + (i + 1), goal: s.goal, type: s.type, path: s.path,
        station: cfg.stations[0].key, date: d, since: new Date().toISOString(),
        input: s.input, output: s.output, accept: s.accept, edge: s.edge,
        questions: [], checks: {}, done: false, demo: true,
      })), logs: [] };
    }
    function loadData(cfg) {
      try {
        const raw = localStorage.getItem('pipeline-panel-data');
        if (raw) {
          const d = JSON.parse(raw);
          // 历史数据归一化：停在最后一站的卡 done 必为 true（旧版拖拽路径会漏置）；
          // 旧卡没有 since（进站时间），拿 date 兜底，停滞计时才有起点
          const lastKey = cfg.stations[cfg.stations.length - 1].key;
          d.items = (d.items || []).map(x => {
            if (x.station === lastKey) x.done = true;
            if (!x.since) x.since = new Date(x.date ? x.date + 'T00:00:00' : Date.now()).toISOString();
            return x;
          });
          return d;
        }
        return null; // 首次打开：交给用户选示例还是空白
      } catch (e) { /* 存储被禁时降级示例数据 */ }
      return seed(cfg);
    }
    function saveData(data) {
      if (!data) return;
      try { localStorage.setItem('pipeline-panel-data', JSON.stringify(data)); } catch (e) {}
    }
    /** 读远端看板状态（宿主 ~/.dsh/storages/pipeline-panel.json）；失败静默。 */
    function pullState(onGot) {
      fetch('/api/pipeline-panel/state').then(r => r.json()).then(j => {
        if (j && j.ok && !j.empty && typeof j.rev === 'number' && j.data) onGot(j);
      }).catch(() => {});
    }
    /** 整板三方合并：baseStr = 上次同步时的数据；local = 现在本地；remote = 宿主冲突时返回的数据。
     *  单卡粒度：只有一边改了取那一边，两边都改本地优先（用户的动作不丢）。 */
    function mergeBoard(baseStr, local, remote) {
      let base = { items: [] };
      try { const b = JSON.parse(baseStr || 'null'); if (b && Array.isArray(b.items)) base = b; } catch (e) {}
      const bs = new Map(base.items.map(i => [i.id, JSON.stringify(i)]));
      const lm = new Map((local && local.items ? local.items : []).map(i => [i.id, i]));
      const rm = new Map((remote && remote.items ? remote.items : []).map(i => [i.id, i]));
      const ids = [];
      (remote && remote.items ? remote.items : []).forEach(i => { if (ids.indexOf(i.id) < 0) ids.push(i.id); });
      (local && local.items ? local.items : []).forEach(i => { if (ids.indexOf(i.id) < 0) ids.push(i.id); });
      const out = [];
      for (const id of ids) {
        const l = lm.get(id), r = rm.get(id), b = bs.get(id);
        const ls = l ? JSON.stringify(l) : null, rs = r ? JSON.stringify(r) : null;
        if (l && r) {
          if (ls === rs) out.push(l);
          else if (b === undefined) out.push(r);
          else if (ls !== b && rs === b) out.push(l);
          else if (ls === b && rs !== b) out.push(r);
          else out.push(l);
        } else if (l) {
          if (b === undefined || ls !== b) out.push(l);
        } else if (r) {
          if (b === undefined || rs !== b) out.push(r);
        }
      }
      return Object.assign({}, remote || {}, { items: out });
    }
    /** 把整板状态推给宿主（带 baseRev 乐观锁）；冲突时单卡合并再推；失败/成功都报 onSync 给面板。 */
    function pushState(data, cfg, revRef, toast, t, setData, onSync, baseStr) {
      const report = typeof onSync === 'function' ? onSync : function () {};
      let bodyText;
      try { bodyText = JSON.stringify({ baseRev: revRef.current, stations: cfg.stations.map(s => s.key), data }); }
      catch (e) { report({ state: 'error', reason: 'encode', retry: true }); return; }
      report({ state: 'saving' });
      try {
        fetch('/api/pipeline-panel/state', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: bodyText,
        }).then(r => r.json()).then(j => {
          if (j && j.ok && typeof j.rev === 'number') {
            revRef.current = j.rev;
            try { localStorage.setItem('pipeline-panel-rev', String(j.rev)); } catch (e) {}
            report({ state: 'ok', rev: j.rev, base: JSON.stringify(data), at: Date.now() });
            return;
          }
          if (j && j.conflict && j.data && typeof j.rev === 'number') {
            // 远端被 AI/另一处改过：单卡三方合并，保留本地这手改动，再推一次
            revRef.current = j.rev;
            try { localStorage.setItem('pipeline-panel-rev', String(j.rev)); } catch (e) {}
            let merged;
            try { merged = mergeBoard(baseStr, data, j.data); } catch (e) { merged = j.data; }
            setData(merged);
            saveData(merged);
            toast(t.boardMerged || t.boardSynced);
            report({ state: 'ok', rev: j.rev, base: JSON.stringify(merged), at: Date.now() });
            return;
          }
          report({ state: 'error', reason: (j && j.error) || 'bad-response', retry: true });
        }).catch(() => report({ state: 'error', reason: 'network', retry: true }));
      } catch (e) { report({ state: 'error', reason: 'network', retry: true }); }
    }
    function loadView() {
      try { return localStorage.getItem('pipeline-panel-view') || 'user'; } catch (e) { return 'user'; }
    }
    function buildChecklist(it, cfg) {
      const c = cfg.checklists;
      return c[it.type] ? c.common.concat(c[it.type]) : c.common;
    }
    // 在制品上限：中间站同时挂的卡数，超限列头变红（软警示，不拦推进）
    const WIP_LIMIT = 3;
    // 用户模板层：质检提炼出的检查项存在 state.templates[type]，与内置清单合并
    function buildChecklistFull(it, cfg, data) {
      const base = buildChecklist(it, cfg);
      const extra = data && data.templates && Array.isArray(data.templates[it.type]) ? data.templates[it.type] : [];
      return base.concat(extra.filter(x => base.indexOf(x) < 0));
    }
    // 站点归一化：面板配置用 key（req/done…），宿主 ops 与旧数据用中文名（需求/归档…），
    // 全部换算成 key 再比较，否则简报过滤、看板分列、抽屉定位全部漏判。
    function normSt(st, cfg) {
      if (!st || !cfg || !Array.isArray(cfg.stations)) return st;
      if (cfg.stations.some(s => s.key === st)) return st;
      const hit = cfg.stations.find(s => s.name === st);
      if (hit) return hit.key;
      const alias = { '需求': 'req', '需求站': 'req', '雏形': 'draft', '雏形站': 'draft', '自测': 'test', '自测站': 'test', '修改': 'fix', '修改站': 'fix', '归档': 'done', '归档站': 'done' };
      return alias[st] || st;
    }
    function checkPct(it, cfg, data) {
      if (it.done) return 100;
      const list = buildChecklistFull(it, cfg, data);
      const done = list.filter((_, i) => it.checks && it.checks[i]).length;
      return Math.round(done / list.length * 100);
    }
    /** 统一挪卡：抽屉推进与看板拖拽都走这里；依赖门与证据门都在这里过。 */
    function moveCard(data, setData, toast, t, cfg, it, target, viaDrop) {
      if (!target || normSt(it.station, cfg) === target.key) return;
      // 依赖门：前置卡没归档，推不了
      const waiting = (it.dependsOn || []).map(did => data.items.find(x => x.id === did)).filter(d => d && !d.done);
      if (waiting.length) return toast(t.depsBlocked.replace('{cards}', waiting.map(d => d.goal).join('、')));
      const isFinal = cfg.stations.indexOf(target) === cfg.stations.length - 1;
      if (isFinal) {
        const acc = it.accept || [];
        const allTicked = acc.length === 0 || acc.every((_, i) => it.acceptDone && it.acceptDone[i]);
        if (!allTicked) {
          // 例外放行：人填过理由就放行一次，放行即清
          if (it.waive && it.waive.reason) { delete it.waive; toast(t.waivedPush); }
          else return toast(t.gateBlocked);
        }
      }
      const movedNow = new Date().toISOString();
      it.station = target.key;
      it.done = !!isFinal; // 归档卡拖回中间站时 done 跟着落回 false，不然简报和依赖门还当它已完成
      it.stamps = it.stamps || {};
      it.stamps[target.key] = movedNow;
      it.since = movedNow; // 进站时间：停滞提醒按它算
      it.lastMovedAt = movedNow;
      if (isFinal && it.recurrence) {
        // 例行单：归档即克隆下一张回第一站
        const nnow = new Date().toISOString();
        const c = { ...it, id: 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), station: cfg.stations[0].key, date: nnow.slice(0, 10), since: nnow, lastMovedAt: nnow, done: false, stamps: {}, asks: [], notes: [{ at: nnow, text: t.recurringNote.replace('{r}', it.recurrence).replace('{g}', it.goal) }], ai: false, accept: (it.accept || []).slice() };
        delete c.checks; delete c.acceptDone; delete c.questions; delete c.tests; delete c.product; delete c.unverified; delete c.dependsOn; delete c.doing; delete c.waive;
        c.recurrence = it.recurrence;
        it.recurrence = '';
        data.items.push(c);
        toast(t.recurringSpawned);
      }
      logLocal(data, 'pushCard', t.logPush(String(it.goal || '').slice(0, 24), target.name));
      setData({ ...data, items: [...data.items] });
      if (!viaDrop) toast(t.pushTitle + target.name + t.pushedSuffix);
    }
    function fmtLogAt(ts) {
      const d = new Date(ts);
      if (isNaN(d.getTime())) return '';
      const p = n => (n < 10 ? '0' : '') + n;
      return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    }
    // 停滞检测：阈值与宿主 index.js 的 STALL_MIN 保持一致
    const STALL_MIN = 30;
    function stallMinutes(it) {
      const raw = it && (it.lastMovedAt || it.since || it.date);
      if (!raw) return 0;
      const s = String(raw);
      const tm = new Date(s.length === 10 ? s + 'T00:00:00' : s).getTime();
      if (!tm) return 0;
      return Math.max(0, Math.floor((Date.now() - tm) / 60000));
    }
    function fmtIdle(min) {
      if (min < 60) return min + 'm';
      const h = Math.floor(min / 60), m = min % 60;
      return h + 'h' + (m ? m + 'm' : '');
    }
    /** 面板侧动作也记进全局动态（宿主 ops 写入的由宿主记，这里记人手拖卡/拍板）。 */
    function logLocal(data, op, text) {
      if (!data) return;
      data.logs = Array.isArray(data.logs) ? data.logs : [];
      data.logs.push({ at: new Date().toISOString(), op: op || '', text: String(text || '') });
      if (data.logs.length > 200) data.logs = data.logs.slice(-200);
    }
    function copyText(t, toast, dict) {
      const done = () => toast(dict.copied);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(t).then(done, () => fallbackCopy(t, done, toast, dict));
      } else fallbackCopy(t, done, toast, dict);
    }
    function fallbackCopy(t, done, toast, dict) {
      const ta = document.createElement('textarea');
      ta.value = t; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast(dict.copyFailed); }
      ta.remove();
    }
    /** 递归收集某张卡的传递依赖（先去重，防环）。 */
    function depChain(items, id, seen) {
      const seenMap = seen || {};
      if (seenMap[id]) return [];
      seenMap[id] = true;
      const c = (items || []).find(x => x.id === id);
      const out = [];
      if (!c) return out;
      for (const did of (c.dependsOn || [])) {
        const d = (items || []).find(x => x.id === did);
        if (!d) continue;
        out.push({ card: d, pending: !d.done });
        out.push(...depChain(items, did, seenMap));
      }
      return out;
    }
    /** 全局最近动态时间线：只列最近 24 小时的推进（最新在前）。 */
    function Timeline({ data, t }) {
      const [open, setOpen] = useState(false);
      const logsAll = Array.isArray(data && data.logs) ? data.logs : [];
      const cutoff = Date.now() - 24 * 3600 * 1000;
      const logs = logsAll.filter(e => e && e.at && new Date(e.at).getTime() >= cutoff);
      return [
        h('div', { key: 'tlgrp', className: 'pp-grp' + (open ? ' open' : ''), onClick: () => setOpen(!open), title: t.timelineHint },
          h('span', { className: 'pp-chev' + (open ? ' open' : '') }, '▸'),
          t.timelineTitle + ' · ' + logs.length),
        h('div', { key: 'tlFold', className: 'pp-fold' + (open ? ' open' : '') },
          h('div', { className: 'pp-fold-in' }, [
            h('div', { key: 'tlhint', className: 'pp-tip', style: { marginBottom: '6px' } }, t.timelineHint),
            logs.length ? logs.slice(-200).reverse().map((e, i) => h('div', { key: 'tl' + i, className: 'pp-log' }, [
              h('span', { className: 'pp-log-at' }, fmtLogAt(e.at)),
              h('span', null, e.text || ''),
            ])) : h('div', { key: 'tlnone', className: 'pp-empty' }, t.timelineEmpty),
          ])),
      ];
    }

    /* ---------- 样式 ---------- */
    const css = `
    .pp-wrap { height: auto; max-height: none; min-height: 0; overflow: visible; box-sizing: border-box; max-width: 1200px; margin: 0 auto; padding: 18px 20px 60px; color: var(--dsw-alias-label-primary, #1f2937); font-size: 14px; animation: pp-fade .25s ease backwards; scroll-behavior: smooth; }
.pp-wrap.pp-user { max-width: 860px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
.pp-board-wrap { overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; padding: 0 2px 8px; }
.pp-card { background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,.07)); border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.25)); border-radius: 14px; padding: 14px 18px; }
.pp-hello { font-size: 15px; margin-bottom: 16px; border: 1px solid rgba(79,142,247,.4); background: linear-gradient(120deg, rgba(79,142,247,.14), rgba(139,92,246,.10)); }
.pp-ask { margin-bottom: 20px; }
.pp-ask h2, .pp-detail h3 { font-size: 16px; margin: 0 0 10px; }
.pp-wrap textarea, .pp-wrap input[type="text"] { width: 100%; box-sizing: border-box; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.35)); border-radius: 8px; font: inherit; background: var(--dsw-alias-bg-layer-2, transparent); color: inherit; transition: border-color .2s ease, box-shadow .2s ease; outline: none; }
.pp-wrap textarea:focus, .pp-wrap input[type="text"]:focus { border-color: #4f8ef7; box-shadow: 0 0 0 3px rgba(79,142,247,.16); }
.pp-wrap textarea { min-height: 72px; resize: vertical; }
.pp-row { display: flex; gap: 10px; align-items: center; margin-top: 10px; }
.pp-btn { padding: 7px 14px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.35)); background: transparent; color: inherit; cursor: pointer; font-size: 13px; transition: border-color .2s ease, color .2s ease, background-color .2s ease, transform .15s ease, box-shadow .2s ease; }
.pp-btn:hover { border-color: #4f8ef7; color: #4f8ef7; transform: translateY(-1px); }
.pp-btn:active { transform: translateY(0) scale(.97); }
.pp-btn.primary { background: linear-gradient(135deg, #4f8ef7, #7c6cf7); border: none; color: #fff; box-shadow: 0 2px 10px rgba(79,142,247,.35); }
.pp-btn.primary:hover { color: #fff; box-shadow: 0 4px 16px rgba(79,142,247,.45); }
.pp-btn.primary:active { transform: translateY(0) scale(.97); box-shadow: 0 1px 6px rgba(79,142,247,.35); }
.pp-tip { color: var(--dsw-alias-label-primary, #1f2937); font-size: 13px;  opacity: .78; }
.pp-copy { margin-top: 10px; }
.pp-copy pre { background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.08)); border: 1px dashed var(--dsw-alias-border-l2, rgba(127,127,127,.35)); border-radius: 8px; padding: 10px 12px; font-size: 13px; white-space: pre-wrap; font-family: inherit; margin: 0 0 8px; }
.pp-h2 { font-size: 15px; color: var(--dsw-alias-label-primary, #1f2937); margin: 4px 0 10px; font-weight: normal;  opacity: .78; }
.pp-grp { display: inline-flex; align-items: center; gap: 7px; margin: 6px 0 12px; padding: 7px 16px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.35)); background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,.08)); color: var(--dsw-alias-label-primary, #1f2937); font-size: 13px; cursor: pointer; user-select: none; transition: background .2s ease, border-color .2s ease, box-shadow .2s ease; }
.pp-grp:hover { background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.14)); box-shadow: 0 1px 6px rgba(0,0,0,.1); }
.pp-grp:hover { opacity: 1; border-color: #4f8ef7; color: #4f8ef7; }
    .pp-ucard { position: relative; overflow: hidden; background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,.07)); border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.25)); border-radius: 14px; padding: 13px 18px 13px 22px; margin-bottom: 12px; cursor: pointer; transition: border-color .2s ease, box-shadow .25s ease, transform .2s ease, background-color .2s ease; }
    .pp-ucard.pp-reveal { opacity: 0; transform: translateY(18px); transition: opacity .38s ease, transform .5s cubic-bezier(.22,1,.36,1), border-color .2s ease, box-shadow .25s ease, background-color .2s ease; }
    .pp-ucard.pp-reveal.pp-in { opacity: 1; transform: none; }
.pp-detail { background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,.07)); border: 1px solid rgba(245,158,11,.85); box-shadow: 0 0 12px rgba(245,158,11,.22); border-radius: 14px; padding: 16px 18px; margin-bottom: 10px; animation: pp-fade-up .28s cubic-bezier(.22,1,.36,1); }
.pp-ucard::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; background: var(--st-color, #3b82f6); transition: width .2s ease; }
.pp-ucard:hover { border-color: var(--st-color, #3b82f6); box-shadow: 0 6px 20px rgba(0,0,0,.13); transform: translateY(-2px); }
.pp-ucard:active { transform: translateY(0) scale(.995); }
.pp-ucard:hover::before { width: 6px; }
.pp-ucard .g { font-size: 15px; font-weight: bold; margin-bottom: 6px; }
.pp-ucard .s { font-size: 13px; display: flex; align-items: center; gap: 10px; }
.pp-st { padding: 2px 10px; border-radius: 10px; font-size: 12px; color: #fff; white-space: nowrap; transition: background-color .3s ease; }
.pp-bar { flex: 1; height: 5px; background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.25)); border-radius: 3px; overflow: hidden; }
.pp-bar i { display: block; height: 100%; background: linear-gradient(90deg, #10b981, #34d399, #10b981); background-size: 200% 100%; border-radius: 3px; transition: width .5s cubic-bezier(.22,1,.36,1); animation: pp-sheen 2.6s linear infinite; }
.pp-ask-tag { color: #f59e0b; font-size: 12px; font-weight: bold; white-space: nowrap; }
.pp-detail .line { font-size: 14px; margin: 6px 0; }
.pp-detail .line b { color: var(--dsw-alias-label-primary, #1f2937); font-weight: normal;  opacity: .78; }
.pp-header { display: flex; gap: 8px; align-items: center; max-width: 1200px; margin: 0 auto; padding: 14px 20px 0; }
.pp-header h1 { font-size: 18px; margin: 0 auto 0 0; background: linear-gradient(90deg, #4f8ef7, #8b5cf6); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; }
.pp-header small { color: var(--dsw-alias-label-primary, #1f2937); font-weight: normal; margin-left: 8px; -webkit-text-fill-color: var(--dsw-alias-label-primary, #1f2937);  opacity: .78; }
.pp-sync { font-size: 12px; color: var(--dsw-alias-label-primary, #1f2937); opacity: .62; white-space: nowrap; }
.pp-sync-err { font-size: 12px; color: #dc2626; border: 1px solid rgba(220,38,38,.45); background: rgba(220,38,38,.08); border-radius: 8px; padding: 4px 10px; cursor: pointer; white-space: nowrap; }
.pp-ask-prog { font-size: 12px; color: var(--dsw-alias-label-primary, #1f2937); opacity: .72; margin: 2px 0 4px; }
.pp-banner { background: linear-gradient(120deg, rgba(79,142,247,.14), rgba(139,92,246,.10)); border: 1px solid rgba(79,142,247,.4); border-radius: 10px; padding: 10px 16px; max-width: 1200px; margin: 10px auto 0; font-size: 13px; display: flex; gap: 10px; align-items: center; animation: pp-fade-up .3s cubic-bezier(.22,1,.36,1) backwards; }
.pp-banner b.pp-b { color: #4f8ef7; }
.pp-board { display: flex; gap: 12px; padding: 14px 20px; overflow-x: auto; }
.pp-col { flex: 1 0 172px; min-width: 172px; background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.06)); border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2)); border-radius: 14px; padding: 10px; transition: border-color .15s; }
.pp-stall { color: #d97706; font-size: 11px; font-weight: bold; white-space: nowrap; }
.pp-stall.hot { color: #dc2626; }
.pp-dep { font-size: 11px; font-weight: bold; white-space: nowrap; padding: 0 6px; border-radius: 999px; }
.pp-dep.ready { color: #059669; background: rgba(16,185,129,.14); }
.pp-dep.wait { color: #b45309; background: rgba(245,158,11,.16); }
.pp-depchain { font-size: 11px; color: #6b7280; margin: -2px 0 6px 2px; line-height: 1.5; }
.pp-doing { font-size: 12px; color: #2563eb; margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pp-prog { font-size: 12px; color: var(--dsw-alias-label-secondary, #6b7280); margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pp-recur-tag { color: #7c3aed; font-size: 11px; font-weight: bold; }
.pp-verify { font-size: 11px; font-weight: bold; opacity: .85; }
.pp-wait { font-size: 11px; color: #d97706; margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pp-col-head.wip-over { color: #dc2626; }
.pp-col-head.wip-over .pp-count { color: #dc2626; font-weight: bold; }
.pp-capbar { display: flex; flex-wrap: wrap; gap: 8px; margin: 2px 0 14px; }
.pp-cap { font-size: 12px; line-height: 1; padding: 6px 12px; border-radius: 999px; background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,.08)); border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.22)); white-space: nowrap; }
.pp-cap b { margin-right: 5px; font-size: 13px; }
    .pp-cap.warn { color: #d97706; }
    .pp-cap.warn.hot { color: #dc2626; }
    .pp-side { position: fixed; right: 14px; bottom: 120px; z-index: 70; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; font-size: 12px; }
    .pp-side-pill { width: 36px; height: 36px; border-radius: 999px; background: #3b82f6; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 14px; cursor: pointer; box-shadow: 0 4px 14px rgba(0,0,0,.25); border: none; }
    .pp-side-pill b { margin-right: 1px; }
    .pp-side-card { width: 236px; max-height: 50vh; overflow-y: auto; background: var(--dsw-alias-bg-layer-2, #1f2937); color: var(--dsw-alias-label-primary, #e5e7eb); border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.25)); border-radius: 12px; padding: 10px 12px; box-shadow: 0 8px 24px rgba(0,0,0,.28); }
    .pp-side-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
    .pp-side-title { font-weight: bold; font-size: 13px; }
    .pp-side-x { background: transparent; border: none; color: inherit; cursor: pointer; font-size: 15px; padding: 0 3px; line-height: 1; }
    .pp-side-row { display: flex; gap: 7px; align-items: baseline; padding: 2px 0; }
    .pp-side-num { font-weight: bold; min-width: 1.3em; text-align: right; }
    .pp-side-row.dim { opacity: .45; }
    .pp-side-list { border-top: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2)); margin-top: 6px; padding-top: 6px; display: flex; flex-direction: column; gap: 5px; }
    .pp-side-item { display: flex; align-items: center; gap: 8px; }
    .pp-side-st { color: var(--st-color, #3b82f6); font-weight: bold; font-size: 11px; white-space: nowrap; }
    .pp-side-goal { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; opacity: .8; min-width: 0; flex: 1; }
.pp-note-dot { background: rgba(139,92,246,.16); color: #8b5cf6; border-radius: 8px; padding: 0 6px; font-size: 11px; font-weight: bold; }
.pp-note { font-size: 13px; display: flex; gap: 8px; align-items: baseline; margin: 4px 0; }
.pp-note small { color: var(--dsw-alias-label-primary, #1f2937); opacity: .6; white-space: nowrap; }
@media (max-width: 720px) {
  .pp-board { padding: 10px 12px; }
  .pp-header { padding: 14px 12px 0; flex-wrap: wrap; }
  .pp-wrap { padding: 12px 12px 60px; }
}
.pp-col.dragover { border-color: #4f8ef7; background: rgba(79,142,247,.10); transition: border-color .2s ease, background-color .2s ease; }
.pp-col-head { font-weight: bold; display: flex; align-items: center; gap: 6px; font-size: 14px; }
.pp-no { width: 18px; height: 18px; border-radius: 50%; color: #fff; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; flex: none; }
.pp-count { margin-left: auto; color: var(--dsw-alias-label-primary, #1f2937); font-size: 12px; font-weight: normal;  opacity: .78; }
.pp-col-sub { color: var(--dsw-alias-label-primary, #1f2937); font-size: 12px; margin: 6px 0 10px;  opacity: .78; }
.pp-kcard { background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,.1)); border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.25)); border-radius: 10px; padding: 10px 12px; margin-bottom: 9px; cursor: grab; font-size: 14px; transition: border-color .2s ease, box-shadow .25s ease, transform .2s ease; animation: pp-fade-up .26s cubic-bezier(.22,1,.36,1); }
.pp-kcard:active { cursor: grabbing; }
.pp-kcard:hover { border-color: #4f8ef7; box-shadow: 0 3px 10px rgba(0,0,0,.10); transform: translateY(-1px); }
.pp-kcard .t { font-weight: bold; margin-bottom: 6px; padding-right: 62px; position: relative; }
.pp-kcard .peek { position: absolute; top: 0; right: 0; color: var(--dsw-alias-label-primary, #1f2937); font-size: 12px; font-weight: normal;  opacity: .78; }
.pp-kcard .m { font-size: 12px; color: var(--dsw-alias-label-primary, #1f2937); margin-bottom: 6px;  opacity: .78; }
.pp-tag { background: rgba(79,142,247,.16); color: #4f8ef7; border-radius: 6px; padding: 1px 7px; font-size: 12px; margin-right: 6px; }
.pp-demo-tag { background: rgba(245,158,11,.18); color: #d97706; border-radius: 6px; padding: 1px 7px; font-size: 12px; margin-right: 6px; }
.pp-firstrun { min-height: 60vh; display: flex; align-items: center; justify-content: center; }
.pp-fc { max-width: 460px; text-align: center; padding: 28px 32px; border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.25)); border-radius: 14px; background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,.08)); }
.pp-fc h2 { margin: 0 0 10px; font-size: 18px; }
.pp-fc p { margin: 0 0 18px; font-size: 14px; opacity: .8; line-height: 1.6; }
.pp-toast-undo { margin-left: 10px; border: none; background: transparent; color: #4f8ef7; cursor: pointer; font: inherit; font-weight: bold; padding: 0; }
.pp-empty { color: var(--dsw-alias-label-primary, #1f2937); font-size: 13px; text-align: center; padding: 18px 0;  opacity: .78; animation: pp-fade .3s ease backwards; }
.pp-arch-toggle { display: flex; align-items: center; justify-content: center; gap: 7px; border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.35)); background: var(--dsw-alias-bg-layer-1, rgba(127,127,127,.08)); border-radius: 8px; padding: 9px 0; text-align: center; font-size: 13px; color: var(--dsw-alias-label-primary, #1f2937); cursor: pointer; user-select: none; transition: background .2s ease, border-color .2s ease, box-shadow .2s ease; animation: pp-fade .3s ease backwards; }
.pp-arch-toggle:hover { background: var(--dsw-alias-bg-layer-2, rgba(127,127,127,.14)); box-shadow: 0 1px 6px rgba(0,0,0,.1); }
.pp-arch-toggle.unfold { margin-bottom: 8px; }
.pp-chev { display: inline-block; font-size: 11px; line-height: 1; opacity: .72; transition: transform .28s cubic-bezier(.22,1,.36,1); }
.pp-chev.open { transform: rotate(90deg); }
.pp-fold { display: grid; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows .32s cubic-bezier(.22,1,.36,1), opacity .26s ease; }
.pp-fold.open { grid-template-rows: 1fr; opacity: 1; }
.pp-fold-in { min-height: 0; overflow: hidden; }
    .pp-log { display: flex; gap: 10px; align-items: baseline; padding: 5px 2px; font-size: 12.5px; color: var(--dsw-alias-label-primary, #1f2937); border-bottom: 1px dashed rgba(127,127,127,.16); }
    .pp-log-at { flex: none; opacity: .55; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .pp-select { max-width: 230px; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.35)); background: transparent; color: inherit; }
.pp-search { display: flex; align-items: center; gap: 6px; margin-bottom: 10px; }
.pp-search input { flex: 1; min-width: 0; padding: 8px 12px; border: 1px solid var(--dsw-alias-border-secondary, rgba(127,127,127,.4)); border-radius: 8px; background: var(--dsw-alias-bg-secondary, transparent); color: var(--dsw-alias-label-primary, #1f2937); font-size: 13px; outline: none; }
.pp-search input:focus { border-color: var(--dsw-alias-border-primary, rgba(127,127,127,.7)); }
.pp-veil { position: fixed; inset: 0; background: rgba(0,0,0,.4); z-index: 90; animation: pp-fade .2s ease backwards; }
.pp-drawer { position: fixed; top: 88px; right: 0; bottom: 0; width: 480px; max-width: 92vw; background: var(--dsw-alias-bg-layer-1, #fff); color: var(--dsw-alias-label-primary, #1f2937); border-left: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.3)); box-shadow: -8px 0 24px rgba(0,0,0,.18); z-index: 91; display: flex; flex-direction: column; animation: pp-slide-in .26s cubic-bezier(.22,1,.36,1) backwards; }
.pp-drawer-head { display: flex; align-items: center; gap: 8px; padding: 14px 18px; border-bottom: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.2)); }
.pp-drawer-head h2 { font-size: 15px; margin: 0; flex: 1; }
.pp-drawer-body { padding: 14px 18px; overflow-y: auto; flex: 1; }
.pp-sec { margin-bottom: 18px; }
.pp-sec h3 { font-size: 14px; margin: 0 0 8px; }
.pp-kv { display: grid; grid-template-columns: 76px 1fr; gap: 6px 10px; font-size: 13px; }
.pp-kv b { color: var(--dsw-alias-label-primary, #1f2937); font-weight: normal;  opacity: .78; }
.pp-chk { display: flex; gap: 8px; align-items: flex-start; font-size: 13px; padding: 4px 0; cursor: pointer; }
.pp-trow { display: flex; gap: 8px; align-items: baseline; font-size: 13px; padding: 4px 0; }
.pp-tmark { flex: none; font-weight: 700; }
.pp-tmark.ok { color: #16a34a; }
.pp-tmark.bad { color: #dc2626; }
.pp-ttext { flex: 1; min-width: 0; }
.pp-chk.done span { color: var(--dsw-alias-label-primary, #1f2937); text-decoration: line-through; opacity: .55; }
.pp-chk input { width: auto; margin-top: 2px; accent-color: #4f8ef7; cursor: pointer; }
.pp-progress { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.pp-progress .pp-bar { height: 6px; }
.pp-progress em { font-size: 12px; color: var(--dsw-alias-label-primary, #1f2937);  opacity: .78; }
.pp-qrow { display: flex; align-items: center; gap: 8px; font-size: 13px; padding: 5px 0; border-bottom: 1px dashed var(--dsw-alias-border-l2, rgba(127,127,127,.3)); }
.pp-qrow span { flex: 1; }
.pp-groupt { font-size: 12px; color: #4f8ef7; margin: 8px 0 2px; }
.pp-modal { position: fixed; inset: 0; background: rgba(0,0,0,.4); z-index: 92; display: flex; align-items: center; justify-content: center; animation: pp-fade .2s ease backwards; }
.pp-sheet { background: var(--dsw-alias-bg-layer-1, #fff); color: var(--dsw-alias-label-primary, #1f2937); border-radius: 14px; padding: 20px 22px; width: 560px; max-width: 92vw; max-height: 88vh; overflow-y: auto; animation: pp-pop .26s cubic-bezier(.22,1,.36,1) backwards; }
.pp-sheet h2 { font-size: 16px; margin: 0 0 12px; }
.pp-f { margin-bottom: 10px; }
.pp-f label { display: block; font-size: 13px; color: var(--dsw-alias-label-primary, #1f2937); margin-bottom: 4px;  opacity: .78; }
.pp-acc { display: flex; gap: 8px; margin-bottom: 6px; }
    .pp-shelf-list { display: flex; flex-direction: column; gap: 10px; max-height: 55vh; overflow-y: auto; margin-bottom: 10px; }
    .pp-shelf-item { border: 1px solid rgba(127,127,127,.28); border-radius: 10px; padding: 10px 12px; }
    .pp-shelf-head { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
    .pp-shelf-date { font-size: 11px; opacity: .5; white-space: nowrap; }
    .pp-shelf-path { font-family: Consolas, monospace; font-size: 11px; opacity: .75; margin-top: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pp-shelf-path.dim { opacity: .4; }
    .pp-shelf-use { font-size: 12px; opacity: .85; margin-top: 6px; white-space: pre-wrap; }
    .pp-shelf-edit { margin-top: 6px; }
    .pp-shelf-edit textarea { width: 100%; min-height: 52px; font: inherit; padding: 8px 10px; border-radius: 8px; border: 1px solid rgba(127,127,127,.35); background: transparent; color: inherit; resize: vertical; }
    .pp-shelf-empty { opacity: .6; padding: 18px 0; text-align: center; }
    .pp-shelf-item .pp-row { margin-top: 8px; }
.pp-x { border: none; background: transparent; color: var(--dsw-alias-label-primary, #1f2937); cursor: pointer; font-size: 13px; flex: none; }
.pp-x:hover { color: #ef4444; }
.pp-toast { position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%); background: #1f2937; color: #fff; border-radius: 10px; padding: 9px 18px; font-size: 13px; z-index: 99; animation: pp-toast-in .25s cubic-bezier(.22,1,.36,1) backwards; }
@keyframes pp-fade { from { opacity: 0; } }
@keyframes pp-fade-up { from { opacity: 0; transform: translateY(8px); } }
@keyframes pp-slide-in { from { opacity: 0; transform: translateX(48px); } }
@keyframes pp-pop { from { opacity: 0; transform: translateY(14px) scale(.98); } }
@keyframes pp-toast-in { from { opacity: 0; transform: translateX(-50%) translateY(10px); } }
@keyframes pp-sheen { from { background-position: 200% 0; } to { background-position: -200% 0; } }
@media (prefers-reduced-motion: reduce) {
  .pp-wrap, .pp-banner, .pp-card, .pp-detail, .pp-ucard, .pp-kcard, .pp-veil, .pp-drawer, .pp-modal, .pp-sheet, .pp-toast, .pp-empty { animation: none; }
  .pp-bar i { transition: none; animation: none; }
  .pp-ucard.pp-reveal { opacity: 1; transform: none; }
  .pp-wrap { scroll-behavior: auto; }
}
`;

    /* ---------- 小组件 ---------- */
    function Bar({ pct }) {
      return h('span', { className: 'pp-bar' }, h('i', { style: { width: pct + '%' } }));
    }
    function StationTag({ st, name }) {
      return h('span', { className: 'pp-st', style: { background: st ? st.color : '#64748b' } }, (st && st.userHint) || name);
    }

    /* ---------- 简报视图 ---------- */
    // 顶层定义：组件引用必须稳定，否则面板重渲染（如弹 toast）会把卡片
    // 连同用户正在输入的答案一起卸载重建。
    function UCard({ it, toast, t, cfg, name, lastKey, stOf, onPass, onReject, onReopen, waitCount, data }) {
      const cardRef = useRef(null);
      // 入场动画状态由 React 管：直接 add('pp-in') 会在 det 翻转重渲染时
      // 被 JSX className 整体重写冲掉，卡片闪回入场前（点开就「缩没」）。
      const [inView, setInView] = useState(false);
      useEffect(() => {
        const el = cardRef.current;
        if (!el) return;
        if (typeof IntersectionObserver === 'undefined') { setInView(true); return; }
        const ob = new IntersectionObserver(es => es.forEach(e => {
          if (e.isIntersecting) { setInView(true); ob.unobserve(e.target); }
        }), { rootMargin: '0px 0px -6% 0px' });
        ob.observe(el);
        return () => ob.disconnect();
      }, []);
      const [det, setDet] = useState(false);
      const [answers, setAnswers] = useState({});
      const [fb, setFb] = useState('');
      const [fbOut, setFbOut] = useState('');
      const [fbBox, setFbBox] = useState(false);
      const [ansBox, setAnsBox] = useState(false);
      const [ansOut, setAnsOut] = useState('');
      const nq = (it.questions || []).length;
      const npend = (it.asks || []).filter(a => a && !a.answer).length;
      const pct = checkPct(it, cfg, data);
      const st = stOf(it);
      const isArch = !!(st && st.key === lastKey);
      const lp = latestProgress(it);
      function genAns() {
        const lines = [];
        (it.questions || []).forEach((q, qi) => {
          const a = (answers[qi] || '').trim();
          if (a) lines.push(t.ask + q + '\nA: ' + a);
        });
        if (!lines.length) return toast(t.ansEmpty);
        setAnsOut(t.ansHeader.replace('{name}', name).replace('{goal}', it.goal) + lines.join('\n'));
        setAnsBox(true);
      }
      function genFb() {
        if (!fb.trim()) return toast(t.fbEmpty);
        setFbOut(t.fbHeader.replace('{name}', name).replace('{goal}', it.goal) + fb.trim());
        setFbBox(true);
      }
      return [
        h('div', { key: 'c' + it.id, ref: cardRef, className: 'pp-ucard pp-reveal' + (inView ? ' pp-in' : '') + (det ? ' det-open' : ''), style: { '--st-color': st ? st.color : '#3b82f6' }, onClick: () => setDet(!det) }, [
          h('div', { className: 'g' }, it.goal),
          h('div', { className: 's' },
            h(StationTag, { st, name: it.station }),
            st && st.key === lastKey && it.type ? h('span', { className: 'pp-tag' }, it.type) : null,
            it.demo ? h('span', { className: 'pp-demo-tag' }, t.demoTag) : null,
            h(Bar, { pct }),
            nq ? h('span', { className: 'pp-ask-tag' }, nq + t.questionsWaiting) : null,
            npend ? h('span', { className: 'pp-ask-tag' }, npend + t.pendingCount) : null,
            (!isArch && stallMinutes(it) >= STALL_MIN) ? h('span', { className: 'pp-stall' + (stallMinutes(it) >= 120 ? ' hot' : ''), title: t.stalledTitle(stallMinutes(it)) }, t.stalled + ' ' + fmtIdle(stallMinutes(it))) : null,
            (it.dependsOn && it.dependsOn.length)
              ? h('span', { className: 'pp-dep' + (waitCount ? ' wait' : ' ready') }, waitCount ? t.depBlocked(waitCount) : t.depReady)
              : null),
          it.doing ? h('div', { className: 'pp-doing' }, '▸ ' + it.doing) : null,
          (lp && !(it.doing && String(lp.text).indexOf(it.doing) >= 0)) ? h('div', { className: 'pp-prog' }, t.progressLabel + lp.text + (lp.at ? ' · ' + fmtLogAt(lp.at) : '')) : null,
          (!isArch && typeof onPass === 'function') ? h('div', { className: 'pp-row' }, [
            h('button', { key: 'ok', className: 'pp-btn primary', onClick: e => { e.stopPropagation(); onPass(it); } }, t.uzPass),
            typeof onReject === 'function' ? h('button', { key: 'rej', className: 'pp-btn', onClick: e => {
              e.stopPropagation();
              const msg = fbOut || (fb.trim() ? t.fbHeader.replace('{name}', name).replace('{goal}', it.goal) + fb.trim() : '');
              if (!msg) { setDet(true); toast(t.fbEmpty); return; }
              onReject(it, msg);
            } }, t.uzReject) : null,
          ]) : null,
          (isArch && typeof onReopen === 'function') ? h('div', { className: 'pp-row' },
            h('button', { className: 'pp-btn', onClick: e => { e.stopPropagation(); onReopen(it); } }, t.reopen)) : null,
        ]),
        det ? h('div', { key: 'd' + it.id, className: 'pp-detail', onClick: e => e.stopPropagation() }, [
          h('h3', null, it.goal),
          h('div', { className: 'line' }, h('b', null, t.type), it.type, '　　', h('b', null, t.path), it.path),
          h('div', { className: 'line' },
            h('b', null, t.now), (st && st.userHint) || it.station,
            st && st.key === lastKey ? t.nowDone : t.nowWip),
          it.owner ? h('div', { className: 'line' }, h('b', null, t.ownerLabel), it.owner) : null,
          it.output ? h('div', { className: 'line' }, h('b', null, t.outputs), it.output) : null,
          nq ? [
            h('div', { key: 'qh', className: 'line', style: { marginTop: '10px' } }, h('b', null, name + t.asksYou)),
            it.questions.map((q, qi) => [
              h('div', { key: 'q' + qi, className: 'line' }, h('b', null, t.ask), q),
              h('textarea', { key: 't' + qi, value: answers[qi] || '', onChange: e => setAnswers({ ...answers, [qi]: e.target.value }) }),
            ]),
            h('div', { key: 'qr', className: 'pp-row' },
              h('button', { className: 'pp-btn primary', onClick: genAns }, t.sendAnswers),
              h('span', { className: 'pp-tip' }, t.skipNote)),
            ansBox ? h('div', { className: 'pp-copy' },
              h('pre', null, ansOut),
              h('button', { className: 'pp-btn primary', onClick: () => copyText(ansOut, toast, t) }, t.copy)) : null,
          ] : null,
          h('div', { className: 'line', style: { marginTop: '10px' } }, h('b', null, t.feedbackAsk), t.feedbackHint),
          h('textarea', { value: fb, onChange: e => setFb(e.target.value) }),
          h('div', { className: 'pp-row' },
            h('button', { className: 'pp-btn primary', onClick: genFb }, t.genFeedback),
            h('span', { className: 'pp-tip' }, t.feedbackTip)),
          fbBox ? h('div', { className: 'pp-copy' },
            h('pre', null, fbOut),
            h('button', { className: 'pp-btn primary', onClick: () => copyText(fbOut, toast, t) }, t.copy)) : null,
        ]) : null,
      ];
    }

    function latestProgress(it) {
      const items = [];
      for (const nt of (it.notes || [])) if (nt && nt.text) items.push({ at: nt.at || '', text: nt.text });
      for (const ts of (it.tests || [])) if (ts && ts.text) items.push({ at: ts.at || '', text: (ts.pass === false ? '✗ ' : '✓ ') + ts.text });
      for (const a of (it.asks || [])) if (a && a.progress) items.push({ at: a.at || '', text: a.progress });
      if (it.doing) items.push({ at: it.since || '', text: '▸ ' + it.doing });
      if (!items.length) return null;
      items.sort((a, b) => String(a.at).localeCompare(String(b.at)));
      return items[items.length - 1];
    }

    // 面板嵌在宿主页里，外层滚动不可靠：给 wrap 设「视口剩余高度」的内层滚动。
    // 挂载时按顶边实际位置量一次，窗口缩放时重算；高度塌了或被裁都是它没跑。
    function useFitScroll(ref) {
      useEffect(() => {
        const el = ref.current;
        if (!el) return;
        function fit() {
          const r = el.getBoundingClientRect();
          el.style.maxHeight = Math.max(240, window.innerHeight - r.top - 18) + 'px';
        }
        fit();
        window.addEventListener('resize', fit);
        return () => window.removeEventListener('resize', fit);
      }, []);
    }

    function UserView({ data, setData, toast, t, cfg, name, sendToSession, getTargets, subscribeTargets }) {
      // 内层原生滚动保留（惯性手感），但高度不按整屏算：嵌在聊天页里时
      // 100vh 会让面板底部永远被裁掉（滚不动的假象）。挂载后按面板顶边的
      // 实际位置动态设 maxHeight，窗口缩放时重算。
      const [need, setNeed] = useState('');
      const [needOuts, setNeedOuts] = useState([]);
      const [q, setQ] = useState('');
      const kw = q.trim().toLowerCase();
      const matchKw = it => !kw || [it.goal, it.type, it.path, it.input, it.output, it.id, it.owner, it.doing].some(x => String(x || '').toLowerCase().indexOf(kw) >= 0);
      const lastKey = cfg.stations[cfg.stations.length - 1].key;
      const waitCountOf = it => (it.dependsOn || []).filter(did => { const d = data.items.find(x => x.id === did); return d && !d.done; }).length;
      const active = data.items.filter(it => normSt(it.station, cfg) !== lastKey).filter(matchKw)
        .sort((a, b) => cfg.stations.findIndex(s => s.key === normSt(a.station, cfg)) - cfg.stations.findIndex(s => s.key === normSt(b.station, cfg)));
      const done = data.items.filter(it => normSt(it.station, cfg) === lastKey).filter(matchKw).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      const [showDone, setShowDone] = useState(false);
      const [showByOwner, setShowByOwner] = useState(false);
      const [sending, setSending] = useState(false);
      const [tgtId, setTgtId] = useState(() => { try { return localStorage.getItem('pipeline-panel-target') || ''; } catch (e) { return ''; } });
      const [tgtList, setTgtList] = useState(() => (typeof getTargets === 'function' ? getTargets() : []));
      useEffect(() => {
        if (typeof getTargets !== 'function') return;
        setTgtList(getTargets());
        if (typeof subscribeTargets !== 'function') return;
        try { const off = subscribeTargets(() => setTgtList(getTargets())); return typeof off === 'function' ? off : undefined; } catch (e) {}
      }, []);
      function chooseTarget(id) { setTgtId(id); try { localStorage.setItem('pipeline-panel-target', id); } catch (e) {} }
      function sendToOwner(text, owner) {
        if (typeof sendToSession !== 'function') { toast(t.sendFail + t.sendNoSvc); return Promise.resolve(); }
        return Promise.resolve(sendToSession(text, owner || undefined)).then(() => toast(t.sendOk)).catch(err => { toast(t.sendFail + (err && err.message ? err.message : String(err || ''))); });
      }
      function passCard(it) {
        it.acceptDone = it.acceptDone || {};
        (it.accept || []).forEach((_, i) => { it.acceptDone[i] = true; });
        const target = cfg.stations[cfg.stations.length - 1];
        if (normSt(it.station, cfg) === target.key) { it.done = true; logLocal(data, 'pushCard', t.logPass(String(it.goal || '').slice(0, 24))); setData({ ...data, items: [...data.items] }); toast(t.uzPass); return; }
        moveCard(data, setData, toast, t, cfg, it, target, false);
      }
      function rejectCard(it, msg) {
        if (!msg) { toast(t.fbEmpty); return; }
        sendToOwner(msg, it.owner);
      }
      function reopenCard(it) {
        const now = new Date().toISOString();
        const first = cfg.stations[0];
        it.station = first.key; it.done = false; it.since = now; it.lastMovedAt = now; it.stamps = it.stamps || {}; it.stamps[first.key] = now;
        it.acceptDone = {}; delete it.waive; delete it.doing;
        it.notes = Array.isArray(it.notes) ? it.notes : [];
        it.notes.push({ at: now, text: '用户返工，打回' + first.name });
        logLocal(data, 'reopen', t.logReopen(String(it.goal || '').slice(0, 24)));
        setData({ ...data, items: [...data.items] });
        toast(t.reworked);
      }
      const wrapRef = useRef(null);
      useFitScroll(wrapRef);
      function stOf(it) { return cfg.stations.find(s => s.key === normSt(it.station, cfg)); }
      function genNeed() {
        if (!need.trim()) return toast(t.needEmpty);
        const txt = t.needHeader.replace('{name}', name) + need.trim() + t.needTail;
        setNeedOuts(prev => (prev[prev.length - 1] === txt ? prev : [...prev, txt]));
      }
      // 没答的排前面，已答的留着可改：点选项或自己写都算答完，不会打一个字就整题消失
      const pending = [];
      for (const it of active) {
        for (const a of (it.asks || [])) if (a) pending.push({ it, a });
      }
      pending.sort((x, y) => (x.a.answer ? 1 : 0) - (y.a.answer ? 1 : 0));
      const [replyOut, setReplyOut] = useState('');
      const [replyBox, setReplyBox] = useState(false);
      function setAskAnswer(it, a, val) {
        const ans = String(val == null ? '' : val).slice(0, 500);
        const wasEmpty = !a.answer;
        a.answer = ans;
        a.answeredAt = ans ? new Date().toISOString() : '';
        if (wasEmpty && ans) logLocal(data, 'answer', t.logAnswer(String(it.goal || '').slice(0, 24), ans.slice(0, 30)));
        setData({ ...data, items: [...data.items] });
      }
      function ownerCards() {
        const groups = new Map();
        for (const it of data.items) {
          for (const a of (it.asks || [])) {
            if (!(a && a.answer)) continue;
            const key = it.owner || '';
            if (!groups.has(key)) groups.set(key, { owner: key, lines: [] });
            groups.get(key).lines.push('· [' + it.goal + '] ' + a.text + '\n  → ' + a.answer);
          }
        }
        return [...groups.values()];
      }
      function genReply() {
        const groups = ownerCards();
        if (!groups.length) return toast(t.pendingEmpty);
        setReplyOut(t.pendingHeader.replace('{name}', name) + groups.map(g => g.lines.join('\n')).join('\n'));
        setReplyBox(true);
      }
      function sendReply() {
        if (sending) return;
        const groups = ownerCards();
        if (!groups.length) return toast(t.pendingEmpty);
        if (typeof sendToSession !== 'function') return toast(t.sendFail + t.sendNoSvc);
        let tasks;
        if (tgtList.some(x => x.id === tgtId)) {
          // 用户显式指定了会话：整条回复发给它
          tasks = [[tgtId, replyOut || (t.pendingHeader.replace('{name}', name) + groups.map(g => g.lines.join('\n')).join('\n'))]];
        } else {
          tasks = groups.map(g => [g.owner || undefined, t.pendingHeader.replace('{name}', name) + g.lines.join('\n')]);
        }
        setSending(true);
        tasks.reduce((p, pair) => p.then(() => sendToSession(pair[1], pair[0])), Promise.resolve()).then(() => {
          setSending(false);
          toast(t.sendOk);
        }).catch(err => {
          setSending(false);
          toast(t.sendFail + (err && err.message ? err.message : String(err || '')));
        });
      }
      return h('div', { ref: wrapRef, className: 'pp-wrap pp-user' }, [
        h('div', { className: 'pp-card pp-hello' },
          t.hello1, h('b', null, t.hello2), t.hello3),
        h('div', { key: 'uq', className: 'pp-search' }, [
          h('input', { className: 'pp-input', value: q, onChange: e => setQ(e.target.value), placeholder: t.searchPh }),
          q ? h('button', { key: 'uq-x', className: 'pp-x', onClick: () => setQ(''), title: '×' }, '×') : null,
        ]),
        h('div', { className: 'pp-capbar' }, (() => {
          const pill = (cls, label, v) => h('span', { className: 'pp-cap' + (cls ? ' ' + cls : '') }, h('b', null, v), label);
          let maxStall = 0, accAll = 0, accDone = 0, stalledN = 0;
          for (const it of active) {
            if (stallMinutes(it) >= STALL_MIN) stalledN++;
            const s = Math.floor(stallMinutes(it) / 1440);
            if (s > maxStall) maxStall = s;
            (it.accept || []).forEach((a, i) => { accAll++; if (it.acceptDone && it.acceptDone[i]) accDone++; });
          }
          return [
            pill('', t.capActive, active.length),
            stalledN ? pill('warn', t.capStalled, stalledN) : null,
            maxStall >= 3 ? pill(maxStall >= 7 ? 'warn hot' : 'warn', t.capStall, maxStall + t.stallSuffix) : null,
            accAll ? pill('', t.capAccept, accDone + '/' + accAll) : null,
            pill('', t.capShipped, done.length),
          ];
        })()),
        h('div', { className: 'pp-card pp-ask' }, [
          h('h2', null, t.askTitle),
          h('textarea', { value: need, onChange: e => setNeed(e.target.value), placeholder: t.askPlaceholder }),
          h('div', { className: 'pp-row' },
            h('button', { className: 'pp-btn primary', onClick: genNeed }, t.askBtn),
            h('span', { className: 'pp-tip' }, t.askTip)),
          needOuts.map((o, oi) => h('div', { key: 'nd' + oi, className: 'pp-copy' },
            h('pre', null, o),
            h('div', { className: 'pp-row' }, [
              h('button', { key: 'cp', className: 'pp-btn primary', onClick: () => copyText(o, toast, t) }, t.copy),
              typeof sendToSession === 'function' ? h('button', { key: 'sd', className: 'pp-btn', disabled: sending, onClick: () => {
                if (sending) return;
                setSending(true);
                Promise.resolve(sendToSession(o, undefined)).then(() => { setSending(false); toast(t.sendOk); }).catch(err => { setSending(false); toast(t.sendFail + (err && err.message ? err.message : String(err || ''))); });
              } }, sending ? t.sending : t.sendNeed) : null,
            ]))),
        ]),
        pending.length ? h('div', { key: 'pending', className: 'pp-card pp-ask' }, [
          h('h2', null, t.pendingTitle),
          h('div', { className: 'pp-tip' }, t.pendingHint),
          ...pending.map(({ it, a }, pi) => {
            const opt = (a.options || []).filter(Boolean);
            return h('div', { key: (a.qid || String(pi)), className: 'pp-ask', style: { borderTop: '1px solid rgba(124,58,237,.18)', paddingTop: '8px' } }, [
              h('div', { className: 'pp-ask-meta' }, t.pendingAbout.replace('{goal}', it.goal),
                a.answer ? h('span', { className: 'pp-ask-tag', style: { marginLeft: '8px' } }, t.pendingAnswered) : null),
              h('div', { className: 'pp-ask-q' }, a.text),
              (() => {
                const st = stOf(it);
                const accAll = (it.accept || []).length;
                const accDone = (it.accept || []).filter((_, i) => it.acceptDone && it.acceptDone[i]).length;
                const line = [t.pendingProgress + (st ? st.name : it.station), accAll ? t.pendingAcc + accDone + '/' + accAll : '', it.doing ? t.pendingDoing + it.doing : ''].filter(Boolean).join(' · ');
                return h('div', { className: 'pp-ask-prog' }, [line, a.progress ? h('span', { style: { display: 'block' } }, a.progress) : null]);
              })(),
              opt.length ? h('div', { className: 'pp-row' }, opt.map((o, oi) =>
                h('button', { key: oi, className: 'pp-btn' + (a.answer === o ? ' primary' : ''), onClick: () => setAskAnswer(it, a, o) }, o))) : null,
              h('input', { type: 'text', style: { width: '100%', boxSizing: 'border-box' }, value: a.answer || '', placeholder: t.pendingYour, onChange: e => setAskAnswer(it, a, e.target.value) }),
              (a.lean || a.def) ? h('div', { className: 'pp-ask-def' }, t.askLean + (a.lean || a.def)) : null,
            ]);
          }),
          h('div', { className: 'pp-row' },
            h('button', { className: 'pp-btn primary', onClick: genReply }, t.pendingReply),
            h('span', { className: 'pp-tip' }, t.pendingTip)),
          replyBox ? h('div', { className: 'pp-copy' },
            h('pre', null, replyOut),
            h('div', { className: 'pp-row' },
              h('button', { className: 'pp-btn primary', onClick: () => copyText(replyOut, toast, t) }, t.copy),
              typeof sendToSession === 'function' ? h('select', {
                className: 'pp-select', value: tgtId, title: t.sendToTip,
                onChange: e => chooseTarget(e.target.value),
              }, [
                h('option', { key: 'cur', value: '' }, t.sendToLabel + t.sendToCurrent),
                ...tgtList.map(x => h('option', { key: x.id, value: x.id }, (x.running ? '● ' : '') + x.title)),
              ]) : null,
              typeof sendToSession === 'function' ? h('button', { className: 'pp-btn primary', disabled: sending, onClick: sendReply }, sending ? t.sending : t.sendToAssistant) : null)) : null,
        ]) : null,
        h('div', { className: 'pp-h2' }, t.inProgress),
        active.length ? active.map(it => h(UCard, { key: it.id, it, toast, t, cfg, data, name, lastKey, stOf, onPass: passCard, onReject: rejectCard, onReopen: reopenCard, waitCount: waitCountOf(it) }))
          : h('div', { className: 'pp-empty' }, t.noneActive),
        active.length ? (() => {
          const groups = [];
          for (const it of active) {
            const key = it.owner || t.ownerNone;
            const g = groups.find(x => x.key === key);
            if (g) g.cards.push(it); else groups.push({ key, cards: [it] });
          }
          return [
            h('div', { key: 'owgrp', className: 'pp-grp' + (showByOwner ? ' open' : ''), onClick: () => setShowByOwner(!showByOwner), title: t.bySessionHint },
              h('span', { className: 'pp-chev' + (showByOwner ? ' open' : '') }, '▸'),
              t.bySession + groups.length),
            h('div', { key: 'owFold', className: 'pp-fold' + (showByOwner ? ' open' : '') },
              h('div', { className: 'pp-fold-in' }, groups.map((g, gi) => h('div', { key: 'ow' + gi, className: 'pp-log' },
                h('span', { className: 'pp-log-at' }, g.cards.length + ' ·'),
                h('span', null, (g.key === t.ownerNone ? g.key : g.key.slice(0, 8) + '…') + '：' + g.cards.map(c => c.goal).join('、').slice(0, 160)))))),
          ];
        })() : null,
        done.length ? [
          h('div', { key: 'grp', className: 'pp-grp' + (showDone ? ' open' : ''), onClick: () => setShowDone(!showDone) },
            h('span', { className: 'pp-chev' + (showDone ? ' open' : '') }, '▸'),
            t.shipped + done.length + t.shippedSuffix),
          h('div', { key: 'doneFold', className: 'pp-fold' + (showDone ? ' open' : '') },
            h('div', { className: 'pp-fold-in' }, done.map(it => h(UCard, { key: it.id, it, toast, t, cfg, data, name, lastKey, stOf, onPass: passCard, onReject: rejectCard, onReopen: reopenCard, waitCount: waitCountOf(it) })))),
        ] : null,
        h(Timeline, { key: 'tl', data, t }),
      ]);
    }

    /* ---------- 工作台视图 ---------- */
    // KCard / Col 提到 Board 外：组件类型每次渲染重建会让 React 卸载重挂整棵子树，拖拽状态也会丢
    function KCard({ it, openDetail, t, cfg, data }) {
      const pct = checkPct(it, cfg, data);
      const isArchived = it.done === true || normSt(it.station, cfg) === cfg.stations[cfg.stations.length - 1].key;
      const stall = isArchived ? 0 : stallMinutes(it);
      const deps = Array.isArray(it.dependsOn) ? it.dependsOn : [];
      const accAll = (it.accept || []).length;
      const accDone = accAll ? (it.accept || []).filter((_, i) => it.acceptDone && it.acceptDone[i]).length : 0;
      const waiting = deps.map(did => (data ? data.items.find(x => x.id === did) : null)).filter(d => d && !d.done);
      return h('div', {
        className: 'pp-kcard', draggable: true,
        onDragStart: e => e.dataTransfer.setData('text/plain', it.id),
        onClick: () => openDetail(it.id),
      }, [
        h('div', { className: 't' }, h('span', { className: 'peek' }, t.peek), it.goal),
        it.doing ? h('div', { className: 'pp-doing' }, '▸ ' + it.doing) : null,
        h('div', { className: 'm' }, h('span', { className: 'pp-tag' }, it.type),
          it.ai ? h('span', { className: 'pp-demo-tag' }, t.aiTag) : null,
          it.demo ? h('span', { className: 'pp-demo-tag' }, t.demoTag) : null,
          it.recurrence ? h('span', { className: 'pp-recur-tag', title: t.recurTitle }, '↻ ' + it.recurrence) : null,
          it.date || '',
          accAll ? h('span', { className: 'pp-verify', title: t.verifyTitle }, accDone + '/' + accAll) : null,
          it.notes && it.notes.length ? h('span', { className: 'pp-note-dot', title: t.aiNotes }, it.notes.length) : null,
          deps.length ? h('span', { className: 'pp-dep' + (waiting.length ? ' wait' : ' ready') }, waiting.length ? t.depBlocked(waiting.length) : t.depReady) : null,
          stall >= STALL_MIN ? h('span', { className: 'pp-stall' + (stall >= 120 ? ' hot' : ''), title: t.stalledTitle(stall) }, t.stalled + ' ' + fmtIdle(stall)) : null),
        waiting.length ? h('div', { className: 'pp-wait' }, t.waitingFor.replace('{cards}', waiting.map(d => d.goal).join('、'))) : null,
        h('div', { className: 'pp-bar', style: { display: 'block', marginBottom: 0 } }, h('i', { style: { width: pct + '%' } })),
      ]);
    }
    function Col({ st, data, setData, toast, t, cfg, openDetail, kw }) {
      const items = data.items.filter(i => normSt(i.station, cfg) === st.key
        && (!kw || [i.goal, i.type, i.path, i.input, i.output, i.id, i.owner, i.doing].some(x => String(x || '').toLowerCase().indexOf(kw) >= 0)));
      const isArch = cfg.stations.indexOf(st) === cfg.stations.length - 1;
      const isFirst = cfg.stations.indexOf(st) === 0;
      const isWip = !isArch && !isFirst; // 中间站在制品上限：超限列头变红警示
      // 归档站可收纳：状态落 localStorage，重开面板仍记住
      const [folded, setFolded] = useState(() => {
        try { return localStorage.getItem('pipeline-panel-arch-folded') === '1'; } catch (e) { return false; }
      });
      function toggleFold() {
        setFolded(f => {
          try { localStorage.setItem('pipeline-panel-arch-folded', f ? '0' : '1'); } catch (e) {}
          return !f;
        });
      }
      return h('div', {
        className: 'pp-col',
        onDragOver: e => { e.preventDefault(); e.currentTarget.classList.add('dragover'); },
        onDragLeave: e => e.currentTarget.classList.remove('dragover'),
        onDrop: e => {
          e.preventDefault(); e.currentTarget.classList.remove('dragover');
          const id = e.dataTransfer.getData('text/plain');
          const it = data.items.find(x => x.id === id);
          if (it) moveCard(data, setData, toast, t, cfg, it, st, true);
        },
      }, [
        h('div', { className: 'pp-col-head' + (isWip && items.length > WIP_LIMIT ? ' wip-over' : '') },
          h('span', { className: 'pp-no', style: { background: st.color } }, cfg.stations.indexOf(st) + 1),
          st.name, h('span', { className: 'pp-count' }, (isWip ? items.length + '/' + WIP_LIMIT + ' · ' : '') + items.length + t.countCards)),
        h('div', { className: 'pp-col-sub' }, st.hint),
        isArch ? h('div', { key: 'fold', className: 'pp-arch-toggle' + (folded ? '' : ' unfold'), onClick: toggleFold, title: folded ? t.archUnfold : t.archFold },
            h('span', { className: 'pp-chev' + (folded ? '' : ' open') }, '▸'),
            folded ? (items.length ? items.length + t.archFolded : t.noCards) : t.archFold)
          : null,
        h('div', { key: 'archfold', className: 'pp-fold' + (isArch && folded ? '' : ' open') },
          h('div', { className: 'pp-fold-in' },
            items.length ? items.map(it => h(KCard, { key: it.id, it, openDetail, t, cfg, data }))
              : h('div', { className: 'pp-empty' }, t.noCards))),
      ]);
    }
    function Board({ data, setData, openDetail, toast, t, cfg }) {
      // 看板过滤：关键词匹配标题/类型/路径/输入输出，空串即全量
      const [q, setQ] = useState('');
      const kw = q.trim().toLowerCase();
      const boardRef = useRef(null);
      useFitScroll(boardRef);
      return h('div', { ref: boardRef, className: 'pp-board-wrap' }, [
        h('div', { className: 'pp-search' }, [
          h('input', { value: q, onChange: e => setQ(e.target.value), placeholder: t.searchPh }),
          q ? h('button', { className: 'pp-x', onClick: () => setQ(''), title: '×' }, '×') : null,
        ]),
        h('div', { className: 'pp-board' },
          cfg.stations.map(st => h(Col, { key: st.key, st, data, setData, toast, t, cfg, openDetail, kw }))),
        h(Timeline, { key: 'tl', data, t }),
      ]);
    }

    function Drawer({ data, setData, id, onClose, toast, t, cfg }) {
      const it = data.items.find(x => x.id === id);
      const [qNew, setQNew] = useState('');
      const [tNew, setTNew] = useState('');
      const [tPass, setTPass] = useState(true);
      const [depNew, setDepNew] = useState('');
      const [unvNew, setUnvNew] = useState('');
      const [waiveReason, setWaiveReason] = useState('');
      const [noteNew, setNoteNew] = useState('');
      const [doingNew, setDoingNew] = useState(null); // null=没动过，用 it.doing
      const [fNew, setFNew] = useState('');
      const [fNote, setFNote] = useState('');
      if (!it) return null;
      const si = cfg.stations.findIndex(s => s.key === normSt(it.station, cfg));
      // 卡片站点 key 不在当前配置里（配置改过站）时，给一条退路：推回第一站
      const next = si < 0 ? cfg.stations[0]
        : si < cfg.stations.length - 1 ? cfg.stations[si + 1] : null;
      const isFinal = !next;
      const nextIsFinal = !!next && cfg.stations.indexOf(next) === cfg.stations.length - 1;
      function advance() { moveCard(data, setData, toast, t, cfg, it, next, false); }
      /** 删整卡：toast 里给 5 秒撤销。 */
      function doDel() {
        const idx = data.items.findIndex(x => x.id === id);
        if (idx < 0) return;
        const removed = data.items[idx];
        const items = data.items.filter(x => x.id !== id);
        setData({ ...data, items });
        onClose();
        toast(t.delCardDone, () => {
          // 函数式更新：撤销基于最新数据插入，不覆盖撤销期间的新操作
          setData(prev => {
            const list = prev.items.filter(x => x.id !== id);
            list.splice(Math.min(idx, list.length), 0, removed);
            return { ...prev, items: list };
          });
        });
      }
      const list = buildChecklistFull(it, cfg, data);
      const pct = checkPct(it, cfg, data);
      function toggleChk(gi) {
        it.checks = it.checks || {};
        it.checks[gi] = !it.checks[gi];
        setData({ ...data, items: [...data.items] });
      }
      function toggleAcc(i) {
        it.acceptDone = it.acceptDone || {};
        it.acceptDone[i] = !it.acceptDone[i];
        setData({ ...data, items: [...data.items] });
      }
      function addQ() {
        if (!qNew.trim()) return toast(t.questionEmpty);
        it.questions = it.questions || [];
        it.questions.push(qNew.trim());
        setQNew('');
        setData({ ...data, items: [...data.items] });
      }
      function delQ(qi) {
        it.questions.splice(qi, 1);
        setData({ ...data, items: [...data.items] });
      }
      function addTest() {
        if (!tNew.trim()) return toast(t.testEmpty);
        it.tests = it.tests || [];
        it.tests.push({ at: new Date().toISOString(), pass: tPass, text: tNew.trim().slice(0, 300) });
        setTNew('');
        setData({ ...data, items: [...data.items] });
      }
      function setDoing() {
        const v = String(doingNew == null ? it.doing || '' : doingNew).trim().slice(0, 120);
        it.doing = v || undefined;
        setDoingNew(null);
        setData({ ...data, items: [...data.items] });
        toast(t.doingSaved);
      }
      function addDep() {
        if (!depNew) return;
        it.dependsOn = it.dependsOn || [];
        if (depNew === it.id || it.dependsOn.indexOf(depNew) >= 0) return setDepNew('');
        it.dependsOn.push(depNew);
        setDepNew('');
        setData({ ...data, items: [...data.items] });
      }
      function delDep(i) { it.dependsOn.splice(i, 1); setData({ ...data, items: [...data.items] }); }
      function addUnv() {
        const v = unvNew.trim().slice(0, 200);
        if (!v) return;
        it.unverified = it.unverified || [];
        if (it.unverified.indexOf(v) < 0) it.unverified.push(v);
        setUnvNew('');
        setData({ ...data, items: [...data.items] });
      }
      function delUnv(i) { it.unverified.splice(i, 1); setData({ ...data, items: [...data.items] }); }
      function addFile() {
        const p = fNew.trim().slice(0, 200);
        if (!p) return;
        it.files = it.files || [];
        if (it.files.some(x => x.path === p)) { setFNew(''); setFNote(''); return; }
        it.files.push({ path: p, note: fNote.trim().slice(0, 120) });
        setFNew(''); setFNote('');
        setData({ ...data, items: [...data.items] });
      }
      function delFile(fi) { it.files.splice(fi, 1); setData({ ...data, items: [...data.items] }); }
      /** 例外放行：填理由 → 放行标记随本次推进一起消耗掉。 */
      function waivePush() {
        if (!waiveReason.trim()) return toast(t.waiveNeedReason);
        it.waive = { at: new Date().toISOString(), reason: waiveReason.trim().slice(0, 200) };
        advance();
      }
      /** 质检提炼：把「没过」的记录一键沉淀成该类型的模板检查项。 */
      function extractTemplate() {
        const fails = (it.tests || []).filter(ts => !ts.pass && ts.text).map(ts => ts.text);
        if (!fails.length) return toast(t.extractEmpty);
        const tpl = (data.templates && Array.isArray(data.templates[it.type]) ? data.templates[it.type] : []).slice();
        let n = 0;
        fails.forEach(f => { if (tpl.indexOf(f) < 0) { tpl.push(f); n++; } });
        if (!n) return toast(t.extractEmpty);
        setData({ ...data, templates: { ...(data.templates || {}), [it.type]: tpl.slice(0, 20) }, items: [...data.items] });
        toast(t.extractDone.replace('{n}', n).replace('{type}', it.type));
      }
      function setAskAnswer(i, v) {
        const a = (it.asks || [])[i];
        if (!a) return;
        const ans = String(v == null ? '' : v).slice(0, 500);
        const wasEmpty = !a.answer;
        a.answer = ans;
        a.answeredAt = ans ? new Date().toISOString() : '';
        if (wasEmpty && ans) logLocal(data, 'answer', t.logAnswer(String(it.goal || '').slice(0, 24), ans.slice(0, 30)));
        setData({ ...data, items: [...data.items] });
      }
      function dismissAsk(i) { it.asks.splice(i, 1); setData({ ...data, items: [...data.items] }); }
      function addNote() {
        const v = noteNew.trim().slice(0, 500);
        if (!v) return toast(t.noteEmpty);
        it.notes = it.notes || [];
        it.notes.push({ at: new Date().toISOString(), text: v });
        setNoteNew('');
        setData({ ...data, items: [...data.items] });
      }
      function delNote(ni) { it.notes.splice(ni, 1); setData({ ...data, items: [...data.items] }); }
      function accRows() {
        return (it.accept || []).map((a, i) => h('label', { key: i, className: 'pp-chk' + (it.acceptDone && it.acceptDone[i] ? ' done' : '') },
          h('input', { type: 'checkbox', checked: !!(it.acceptDone && it.acceptDone[i]), onChange: () => toggleAcc(i) }),
          h('span', null, a)));
      }
      function chkRows() {
        const c = cfg.checklists;
        const extra = data.templates && Array.isArray(data.templates[it.type]) ? data.templates[it.type] : [];
        const typeLen = c[it.type] ? c[it.type].length : 0;
        const rows = [];
        rows.push(h('div', { key: 'gcommon', className: 'pp-groupt' }, t.commonGroup));
        c.common.forEach((cc, i) => rows.push(chkRow(cc, i)));
        if (typeLen) {
          rows.push(h('div', { key: 'gtype', className: 'pp-groupt' }, it.type));
          c[it.type].forEach((cc, i) => rows.push(chkRow(cc, c.common.length + i)));
        }
        if (extra.length) {
          rows.push(h('div', { key: 'gtpl', className: 'pp-groupt' }, t.tplGroup));
          extra.forEach((cc, i) => rows.push(chkRow(cc, c.common.length + typeLen + i)));
        }
        return rows;
      }
      function chkRow(cc, gi) {
        return h('label', { key: 'c' + gi, className: 'pp-chk' + (it.checks && it.checks[gi] ? ' done' : '') },
          h('input', { type: 'checkbox', checked: !!(it.checks && it.checks[gi]), onChange: () => toggleChk(gi) }),
          h('span', null, cc));
      }
      function stampRows() {
        const s = it.stamps || {};
        return cfg.stations.filter(st => s[st.key]).map(st => h('div', { key: st.key, className: 'pp-stamp' },
          h('i', { style: { background: st.color } }), st.name,
          h('span', { className: 'pp-shelf-date' }, String(s[st.key]).slice(0, 10))));
      }
      const stName = si >= 0 ? cfg.stations[si].name : it.station;
      return [
        h('div', { key: 'v', className: 'pp-veil', onClick: onClose }),
        h('aside', { key: 'd', className: 'pp-drawer' }, [
          h('div', { className: 'pp-drawer-head' }, [
            h('h2', null, it.goal),
            next ? h('button', { className: 'pp-btn primary', onClick: advance, title: t.pushTitle + next.name }, t.pushTo + next.name + ' →') : null,
            h('button', { className: 'pp-btn', onClick: doDel, title: t.delCardTitle }, t.delCard),
            h('button', { className: 'pp-btn', onClick: onClose }, t.drawerCollapse),
          ]),
          h('div', { className: 'pp-drawer-body' }, [
            h('div', { className: 'pp-sec', style: { background: 'rgba(59,130,246,.12)', borderRadius: '8px', padding: '8px 12px', fontSize: '13px', color: 'rgba(127,127,127,.95)', marginBottom: '16px' } },
              t.youAreAt, h('b', { style: { color: '#3b82f6' } }, stName), isFinal ? t.atFinal : t.atWip),
            h('div', { className: 'pp-row' },
              h('input', { type: 'text', style: { flex: 1 },
                value: doingNew == null ? (it.doing || '') : doingNew,
                onChange: e => setDoingNew(e.target.value),
                onBlur: () => { if (doingNew != null && doingNew !== (it.doing || '')) setDoing(); },
                onKeyDown: e => { if (e.key === 'Enter') setDoing(); },
                placeholder: t.doingPlaceholder }),
              h('button', { className: 'pp-btn', onClick: setDoing }, t.doingBtn)),
            h('div', { className: 'pp-sec' }, [
              h('h3', null, t.specSection),
              h('div', { className: 'pp-kv' },
                h('b', null, t.specType), h('span', null, h('span', { className: 'pp-tag' }, it.type)),
                h('b', null, t.pathLabel), h('span', null, it.path),
                it.basedOn ? h('b', null, t.basedOnLabel) : null,
                it.basedOn ? h('span', null, (data.items.find(x => x.id === it.basedOn) || {}).goal || it.basedOn) : null,
                h('b', null, t.date), h('span', null, it.date || '—'),
                h('b', null, t.input), h('span', null, it.input || '—'),
                h('b', null, t.output), h('span', null, it.output || '—'),
                h('b', null, t.edge), h('span', null, it.edge || '—'),
                it.recurrence ? h('b', null, t.recurrenceLabel) : null,
                it.recurrence ? h('span', null, h('span', { className: 'pp-recur-tag' }, '↻ ' + it.recurrence)) : null),
            ]),
            (it.stamps && Object.keys(it.stamps).length) ? h('div', { className: 'pp-sec' }, [
              h('h3', null, t.journeySection),
              ...stampRows(),
            ]) : null,
            isFinal ? h('div', { className: 'pp-sec', style: { background: 'rgba(16,185,129,.08)', borderRadius: '8px', padding: '10px 12px' } }, [
              h('h3', null, t.filesSection),
              h('div', { className: 'pp-kv' },
                h('b', null, t.productLabel),
                h('span', null, (it.product && it.product.use) || t.productNone),
                h('b', null, t.testsBrief),
                h('span', null, ((it.tests || []).filter(ts => ts.pass).length) + '/' + ((it.tests || []).length) + ' ✓')),
              ...(it.files || []).length
                ? it.files.map((f, fi) => h('div', { key: fi, className: 'pp-qrow' },
                    h('span', null, f.path + (f.note ? ' — ' + f.note : '')),
                    h('button', { className: 'pp-x', title: t.delFile, onClick: () => delFile(fi) }, '✕')))
                : [h('div', { key: 'e', className: 'pp-empty' }, t.filesEmpty)],
              h('div', { className: 'pp-row' },
                h('input', { type: 'text', style: { flex: 1 }, value: fNew, onChange: e => setFNew(e.target.value), placeholder: t.filePh }),
                h('input', { type: 'text', style: { width: '160px' }, value: fNote, onChange: e => setFNote(e.target.value), placeholder: t.fileNotePh }),
                h('button', { className: 'pp-btn', onClick: addFile }, t.fileAdd)),
            ]) : null,
            h('div', { className: 'pp-sec' }, [
              h('h3', null, t.depsSection),
              ...(it.dependsOn || []).length
                ? it.dependsOn.map((did, di) => { const d = data.items.find(x => x.id === did);
                    const chain = depChain(data.items, did);
                    return h('div', { key: di },
                      h('div', { className: 'pp-qrow' }, h('span', null, (d ? d.goal : did) + (d && !d.done ? t.depsPending : '')),
                        h('button', { className: 'pp-x', title: t.delDep, onClick: () => delDep(di) }, '✕')),
                      chain.length ? h('div', { className: 'pp-depchain' }, t.depChainLabel + '：' + chain.map(x => (x.card.goal || x.card.id) + (x.pending ? t.depsPending : '')).join(' → ')) : null);
                  })
                : [h('div', { key: 'e', className: 'pp-empty' }, t.depsEmpty)],
              h('div', { className: 'pp-row' },
                (() => { const opts = data.items.filter(x => x.id !== it.id);
                  return opts.length ? h('select', { value: depNew, onChange: e => setDepNew(e.target.value), style: { flex: 1 } },
                    h('option', { value: '' }, t.depsPick),
                    opts.map(o => h('option', { key: o.id, value: o.id }, o.goal)))
                  : h('div', { className: 'pp-empty', style: { flex: 1 } }, t.depsOnly); })(),
                h('button', { className: 'pp-btn', onClick: addDep }, t.depsAdd)),
            ]),
            h('div', { className: 'pp-sec' }, [h('h3', null, t.acceptSection), ...(accRows().length ? accRows() : [h('div', { key: 'e', className: 'pp-empty' }, '—')])]),
            nextIsFinal ? h('div', { className: 'pp-row' },
              h('input', { type: 'text', style: { flex: 1 }, value: waiveReason, onChange: e => setWaiveReason(e.target.value), placeholder: t.waiveLabel }),
              h('button', { className: 'pp-btn', onClick: waivePush, title: t.waiveBtn }, t.waiveBtn)) : null,
            h('div', { className: 'pp-sec' }, [
              h('h3', null, t.unvSection),
              ...(it.unverified || []).length
                ? it.unverified.map((v, vi) => h('div', { key: vi, className: 'pp-qrow' }, h('span', null, v),
                    h('button', { className: 'pp-x', title: t.delUnv, onClick: () => delUnv(vi) }, '✕')))
                : [h('div', { key: 'e', className: 'pp-empty' }, t.unvEmpty)],
              h('div', { className: 'pp-row' },
                h('input', { type: 'text', style: { flex: 1 }, value: unvNew, onChange: e => setUnvNew(e.target.value), placeholder: t.unvPlaceholder }),
                h('button', { className: 'pp-btn', onClick: addUnv }, t.unvAdd)),
            ]),
            h('div', { className: 'pp-sec' }, [
              h('h3', null, t.testsSection),
              ...(it.tests || []).length
                ? it.tests.map((ts, ti) => h('div', { key: ti, className: 'pp-trow' },
                    h('span', { className: 'pp-tmark' + (ts.pass ? ' ok' : ' bad') }, ts.pass ? '✓' : '✗'),
                    h('span', { className: 'pp-ttext' }, ts.text),
                    h('span', { className: 'pp-shelf-date' }, (ts.at || '').slice(0, 10))))
                : [h('div', { key: 'e', className: 'pp-empty' }, t.testsEmpty)],
              h('div', { className: 'pp-row' },
                h('button', { className: 'pp-btn' + (tPass ? ' primary' : ''), onClick: () => setTPass(true), title: t.testPassTitle }, '✓'),
                h('button', { className: 'pp-btn' + (!tPass ? ' primary' : ''), onClick: () => setTPass(false), title: t.testFailTitle }, '✗'),
                h('input', { type: 'text', style: { flex: 1 }, value: tNew, onChange: e => setTNew(e.target.value), placeholder: t.testPlaceholder }),
                h('button', { className: 'pp-btn', onClick: addTest }, t.testAdd)),
              (it.tests || []).some(ts => !ts.pass) ? h('div', { className: 'pp-row' },
                h('button', { className: 'pp-btn', onClick: extractTemplate }, t.extractBtn)) : null,
            ]),
            (it.asks || []).length ? h('div', { className: 'pp-sec', style: { background: 'rgba(124,58,237,.10)', borderRadius: '8px', padding: '10px 12px' } }, [
              h('h3', null, t.asksSection),
              ...it.asks.map((a, ai2) => {
                const cur = a.answer || '';
                const opt = (a.options || []).filter(Boolean);
                return h('div', { key: ai2, className: 'pp-ask' }, [
                  h('div', { className: 'pp-ask-q' }, a.text),
                  opt.length ? h('div', { className: 'pp-row' }, opt.map((o, oi) =>
                    h('button', { key: oi, className: 'pp-btn' + (cur === o ? ' primary' : ''), onClick: () => setAskAnswer(ai2, o) }, o))) : null,
                  h('input', { type: 'text', style: { width: '100%', boxSizing: 'border-box' }, value: cur, placeholder: t.pendingYour, onChange: e => setAskAnswer(ai2, e.target.value) }),
                  (a.lean || a.def) ? h('div', { className: 'pp-ask-def' }, t.askLean + (a.lean || a.def)) : null,
                  cur ? h('div', { className: 'pp-ask-meta' }, t.pendingAnswered) : null,
                  h('div', { className: 'pp-row' },
                    h('button', { className: 'pp-btn', onClick: () => dismissAsk(ai2) }, t.askDismiss)),
                ]);
              }),
            ]) : null,
            h('div', { className: 'pp-sec' }, [
              h('h3', null, t.questionsSection),
              ...(it.questions || []).length
                ? it.questions.map((q, qi) => h('div', { key: qi, className: 'pp-qrow' }, h('span', null, q),
                    h('button', { className: 'pp-x', title: t.delQuestion, onClick: () => delQ(qi) }, '✕')))
                : [h('div', { key: 'e', className: 'pp-empty' }, t.noQuestions)],
              h('div', { className: 'pp-row' },
                h('input', { type: 'text', value: qNew, onChange: e => setQNew(e.target.value), placeholder: t.questionPlaceholder }),
                h('button', { className: 'pp-btn', onClick: addQ }, t.addQuestion)),
            ]),
            h('div', { className: 'pp-sec' }, [
              h('h3', null, t.checklistSection),
              h('div', { className: 'pp-progress' }, h('span', { className: 'pp-bar' }, h('i', { style: { width: pct + '%' } })), h('em', null, pct + '%')),
              ...chkRows(),
            ]),
            h('div', { className: 'pp-sec' }, [
              h('h3', null, t.aiNotes),
              ...(it.notes || []).length
                ? it.notes.map((n, ni) => h('div', { key: ni, className: 'pp-note' },
                    h('small', null, String(n.at || '').slice(0, 10)), h('span', null, n.text),
                    h('button', { className: 'pp-x', title: t.delNote, onClick: () => delNote(ni) }, '✕')))
                : [h('div', { key: 'e', className: 'pp-empty' }, t.noNotes)],
              h('div', { className: 'pp-row' },
                h('input', { type: 'text', style: { flex: 1 }, value: noteNew, onChange: e => setNoteNew(e.target.value), placeholder: t.notePlaceholder }),
                h('button', { className: 'pp-btn', onClick: addNote }, t.noteAdd)),
            ]),
          ]),
        ]),
      ];
    }

    function NewModal({ data, setData, onClose, toast, t, cfg }) {
      const [f, setF] = useState({ goal: '', type: cfg.typesOrder[0], path: '', input: '', output: '', edge: '' });
      const [acc, setAcc] = useState(() => buildChecklistFull({ type: cfg.typesOrder[0] }, cfg, data));
      function pickType(v) {
        setF({ ...f, type: v });
        setAcc(buildChecklistFull({ type: v }, cfg, data));
      }
      function save() {
        if (!f.goal.trim()) return toast(t.goalEmpty);
        const accept = acc.map(a => a.trim()).filter(Boolean);
        data.items.push({
          id: 'i' + Date.now(), goal: f.goal.trim(), type: f.type,
          path: f.path.trim(), station: cfg.stations[0].key,
          date: new Date().toISOString().slice(0, 10),
          since: new Date().toISOString(),
          input: f.input.trim(), output: f.output.trim(),
          accept, edge: f.edge.trim(), questions: [], checks: {}, done: false,
        });
        setData({ ...data, items: [...data.items] });
        onClose();
        toast(t.saved);
      }
      return h('div', { className: 'pp-modal', onClick: e => { if (e.target === e.currentTarget) onClose(); } },
        h('div', { className: 'pp-sheet' }, [
          h('h2', null, t.newTitle),
          h('div', { className: 'pp-f' }, h('label', null, t.goalLabel),
            h('input', { type: 'text', value: f.goal, onChange: e => setF({ ...f, goal: e.target.value }), placeholder: t.goalPlaceholder })),
          h('div', { className: 'pp-f' }, h('label', null, t.typeLabel),
            h('select', { value: f.type, onChange: e => pickType(e.target.value), style: { width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid rgba(127,127,127,.35)', background: 'transparent', color: 'inherit', font: 'inherit' } },
              cfg.typesOrder.map(tp => h('option', { key: tp, value: tp }, tp)))),
          h('div', { className: 'pp-f' }, h('label', null, t.pathLabel),
            h('input', { type: 'text', value: f.path, onChange: e => setF({ ...f, path: e.target.value }), placeholder: t.pathPlaceholder })),
          h('div', { className: 'pp-f' }, h('label', null, t.inputLabel),
            h('textarea', { value: f.input, onChange: e => setF({ ...f, input: e.target.value }) })),
          h('div', { className: 'pp-f' }, h('label', null, t.outputLabel),
            h('textarea', { value: f.output, onChange: e => setF({ ...f, output: e.target.value }) })),
          h('div', { className: 'pp-f' }, h('label', null, t.acceptLabel),
            acc.map((a, i) => h('div', { key: i, className: 'pp-acc' },
              h('input', { type: 'text', value: a, onChange: e => setAcc(acc.map((x, j) => j === i ? e.target.value : x)) }),
              h('button', { className: 'pp-x', onClick: () => setAcc(acc.filter((_, j) => j !== i)), title: t.delRow }, '✕'))),
            h('button', { className: 'pp-btn', onClick: () => setAcc([...acc, '']) }, t.addRow),
            h('button', { className: 'pp-btn', onClick: () => setAcc(buildChecklistFull({ type: f.type }, cfg, data)), title: t.tplApply }, t.tplApply)),
          h('div', { className: 'pp-f' }, h('label', null, t.edgeLabel),
            h('textarea', { value: f.edge, onChange: e => setF({ ...f, edge: e.target.value }) })),
          h('div', { className: 'pp-row' },
            h('button', { className: 'pp-btn primary', onClick: save }, t.saveCard),
            h('button', { className: 'pp-btn', onClick: onClose }, t.cancelCard)),
        ]));
    }

    /* ---------- 成品库：归档站的单子 = 做过的工具，可登记用法、一键派生 ---------- */
    function ShelfModal({ data, setData, onClose, toast, t, cfg }) {
      const lastKey = cfg.stations[cfg.stations.length - 1].key;
      const firstKey = cfg.stations[0].key;
      const done = data.items.filter(it => it.station === lastKey);
      const [editId, setEditId] = useState(null);
      const [useDraft, setUseDraft] = useState('');
      function saveUse(it) {
        it.product = { use: useDraft.trim().slice(0, 300), at: new Date().toISOString() };
        setData({ ...data, items: [...data.items] });
        setEditId(null);
        toast(t.saved);
      }
      function spawn(it) {
        data.items.push({
          id: 'i' + Date.now(), goal: it.goal, type: it.type || cfg.typesOrder[0],
          path: it.path || '', station: firstKey,
          date: new Date().toISOString().slice(0, 10),
          since: new Date().toISOString(),
          input: it.input || '', output: it.output || '', edge: it.edge || '',
          accept: [], questions: [], checks: {}, done: false,
          notes: [{ at: new Date().toISOString(), text: t.shelfFrom + '「' + it.goal + '」' }],
        });
        setData({ ...data, items: [...data.items] });
        toast(t.shelfSpawned);
      }
      return h('div', { className: 'pp-modal', onClick: e => { if (e.target === e.currentTarget) onClose(); } },
        h('div', { className: 'pp-sheet' }, [
          h('h2', null, t.shelfTitle),
          done.length ? h('div', { className: 'pp-shelf-list' }, done.map(it =>
            h('div', { key: it.id, className: 'pp-shelf-item' }, [
              h('div', { className: 'pp-shelf-head' }, [
                h('b', null, it.goal),
                h('span', { className: 'pp-shelf-date' }, [
                  it.date,
                  data.items.filter(x => x.basedOn === it.id).length
                    ? ' · ' + t.shelfDerived(data.items.filter(x => x.basedOn === it.id).length)
                    : null,
                ]),
              ]),
              it.path ? h('div', { className: 'pp-shelf-path' }, it.path) : h('div', { className: 'pp-shelf-path dim' }, t.shelfNoPath),
              editId === it.id
                ? h('div', { className: 'pp-shelf-edit' }, [
                    h('textarea', { value: useDraft, onChange: e => setUseDraft(e.target.value), placeholder: t.shelfUsePlaceholder }),
                    h('div', { className: 'pp-row' },
                      h('button', { className: 'pp-btn primary', onClick: () => saveUse(it) }, t.shelfSaveUse),
                      h('button', { className: 'pp-btn', onClick: () => setEditId(null) }, t.cancelCard)),
                  ])
                : [
                    it.product && it.product.use ? h('div', { className: 'pp-shelf-use' }, it.product.use) : null,
                    h('div', { className: 'pp-row' }, [
                      h('button', { className: 'pp-btn', onClick: () => { setEditId(it.id); setUseDraft(it.product && it.product.use || ''); } }, t.shelfRegister),
                      it.product && it.product.use ? h('button', { className: 'pp-btn', onClick: () => copyText(it.product.use, toast, t) }, t.shelfCopyUse) : null,
                      h('button', { className: 'pp-btn primary', onClick: () => spawn(it) }, t.shelfSpawn),
                    ]),
                  ],
            ]))) : h('div', { className: 'pp-shelf-empty' }, t.shelfEmpty),
          h('div', { className: 'pp-row' }, h('button', { className: 'pp-btn', onClick: onClose }, t.cancelCard)),
        ]));
    }

    /* ---------- 首次打开：示例还是空白 ---------- */
    function FirstRun({ onPick, t }) {
      return h('div', { className: 'pp-firstrun' },
        h('div', { className: 'pp-fc' }, [
          h('h2', null, t.firstTitle),
          h('p', null, t.firstHint),
          h('div', { className: 'pp-row', style: { justifyContent: 'center' } }, [
            h('button', { className: 'pp-btn primary', onClick: () => onPick('demo') }, t.firstDemo),
            h('button', { className: 'pp-btn', onClick: () => onPick('blank') }, t.firstBlank),
          ]),
        ]));
    }

    /* ---------- 侧边栏图标（流水线站点） ---------- */
    function PanelIcon(props) {
      const size = typeof props.size === 'number' ? props.size : 16;
      const dot = (cx, r, fill, extra) => h('circle', Object.assign({ cx, cy: 12, r, fill, stroke: fill ? 'none' : 'currentColor', strokeWidth: 1.4 }, extra || {}));
      return h('svg', { viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': true }, [
        h('path', { key: 'l', d: 'M2.5 12h18', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', opacity: .4, fill: 'none' }),
        dot(2.5, 1.5, 'none', { key: 'd1', opacity: .85 }),
        dot(7, 1.5, 'none', { key: 'd2', opacity: .85 }),
        dot(11.5, 1.5, 'none', { key: 'd3', opacity: .85 }),
        dot(16, 1.5, 'none', { key: 'd4', opacity: .85 }),
        dot(20.5, 2, 'currentColor', { key: 'd5' }),
      ]);
    }

    /* ---------- 根组件 ---------- */
    function Panel({ t, cfg, name, sendToSession, getTargets, subscribeTargets }) {
      const [data, setData] = useState(() => loadData(cfg));
      const [view, setView] = useState(loadView);
      const [drawerId, setDrawerId] = useState(null);
      const [modal, setModal] = useState(null); // 'new' 建单 | 'shelf' 成品库
      const [banner, setBanner] = useState(() => {
        try { return !localStorage.getItem('pipeline-panel-banner-off'); } catch (e) { return true; }
      });
      const [msg, setMsg] = useState('');
      const timer = useRef(null);
      const snapTimer = useRef(null);
      const retryTimer = useRef(null);
      const revRef = useRef(() => 0);
      const baseRef = useRef(null);   // 上次同步的数据快照（JSON），冲突合并用
      const pendingRemote = useRef(null);
      const tickRef = useRef(null);
      const dataRef = useRef(data);
      dataRef.current = data;
      const [sync, setSync] = useState({ state: 'idle' });
      function reportSync(s) {
        if (!s) return;
        if (s.state === 'ok') {
          if (s.base) baseRef.current = s.base;
          if (retryTimer.current) { clearTimeout(retryTimer.current); retryTimer.current = null; }
        }
        setSync(s);
        if (s.state === 'error' && s.retry && !retryTimer.current) {
          retryTimer.current = setTimeout(() => {
            retryTimer.current = null;
            const d = dataRef.current;
            if (d) pushState(d, cfg, revRef, toast, t, setData, reportSync, baseRef.current);
          }, 5000);
        }
      }
      function pushNow() {
        if (retryTimer.current) { clearTimeout(retryTimer.current); retryTimer.current = null; }
        const d = dataRef.current;
        if (d) pushState(d, cfg, revRef, toast, t, setData, reportSync, baseRef.current);
      }
      useEffect(() => {
        try { revRef.current = Number(localStorage.getItem('pipeline-panel-rev')) || 0; } catch (e) {}
        // 打开面板先拉一次远端：AI 在面板关着时写过的单子这里接住
        pullState(j => {
          if (typeof j.rev === 'number' && j.rev > revRef.current) {
            revRef.current = j.rev;
            try { localStorage.setItem('pipeline-panel-rev', String(j.rev)); } catch (e) {}
            baseRef.current = JSON.stringify(j.data);
            setData(j.data);
            saveData(j.data);
          }
        });
      }, []);
      useEffect(() => {
        saveData(data);
        if (!data) return undefined;
        // 连续勾选/拖动只在停手 800ms 后推一次整板状态，不逐次 POST
        clearTimeout(snapTimer.current);
        snapTimer.current = setTimeout(() => pushState(data, cfg, revRef, toast, t, setData, reportSync, baseRef.current), 800);
        return () => clearTimeout(snapTimer.current);
      }, [data]);
      // 远端变化：轮询兜底（3s）+ 可见性/失焦立刻拉；正在输入时先挂起，失焦再套用
      useEffect(() => {
        const applyRemote = j => {
          if (typeof j.rev === 'number' && j.rev > revRef.current) {
            revRef.current = j.rev;
            try { localStorage.setItem('pipeline-panel-rev', String(j.rev)); } catch (e) {}
            baseRef.current = JSON.stringify(j.data);
            setData(j.data);
            saveData(j.data);
          }
        };
        const tick = () => pullState(j => {
          const el = document.activeElement;
          if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) { pendingRemote.current = j; return; }
          pendingRemote.current = null;
          applyRemote(j);
        });
        tickRef.current = tick;
        const flush = () => {
          setTimeout(() => {
            const p = pendingRemote.current;
            if (!p) return;
            const el = document.activeElement;
            if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
            pendingRemote.current = null;
            applyRemote(p);
          }, 0);
        };
        const onVis = () => { if (document.visibilityState === 'visible') tick(); };
        const iv = setInterval(tick, 3000);
        document.addEventListener('visibilitychange', onVis);
        document.addEventListener('focusout', flush);
        return () => {
          clearInterval(iv);
          document.removeEventListener('visibilitychange', onVis);
          document.removeEventListener('focusout', flush);
          tickRef.current = null;
        };
      }, []);
      // SSE：宿主写状态时推 rev，面板立刻拉；连不上就靠上面的轮询
      useEffect(() => {
        let es = null;
        try {
          if (typeof EventSource === 'undefined') return undefined;
          es = new EventSource('/api/pipeline-panel/events');
          es.onmessage = ev => {
            try {
              const m = JSON.parse(ev.data);
              if (m && typeof m.rev === 'number' && m.rev > revRef.current && tickRef.current) tickRef.current();
            } catch (e) {}
          };
          es.onerror = () => {}; // 服务端带 retry: 5000，断了让 EventSource 自己重连，别永久关闭
        } catch (e) {}
        return () => { try { if (es) es.close(); } catch (e) {} };
      }, []);
      useEffect(() => {
        try { localStorage.setItem('pipeline-panel-view', view); } catch (e) {}
      }, [view]);
      // Esc 一按：抽屉、新建弹层，谁开着关谁
      useEffect(() => {
        function onKey(ev) {
          if (ev.key !== 'Escape') return;
          setModal(false);
          setDrawerId(null);
        }
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
      }, []);
      function toast(m, undo) {
        setMsg({ text: m, undo });
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setMsg(''), undo ? 5000 : 2400);
      }
      function pickStart(kind) {
        setData(kind === 'demo' ? seed(cfg) : { items: [], logs: [] });
        toast(kind === 'demo' ? t.firstDemoLoaded : t.firstBlankLoaded);
      }
      if (data === null) {
        return h('div', null, [
          h('style', null, css),
          h('div', { className: 'pp-header' }, h('h1', null, t.title)),
          h(FirstRun, { onPick: pickStart, t }),
        ]);
      }
      function exportJson() {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'pipeline-data-' + new Date().toISOString().slice(0, 10) + '.json';
        a.click();
        URL.revokeObjectURL(a.href);
      }
      function importJson(ev) {
        const file = ev.target.files[0];
        if (!file) return;
        const r = new FileReader();
        r.onload = () => {
          try {
            const obj = JSON.parse(r.result);
            if (!Array.isArray(obj.items)) throw new Error(t.importMissing);
            if (!window.confirm(t.importConfirm)) { ev.target.value = ''; return; }
            // 导入后悔药：覆盖前把当前数据存进备份槽，toast 里给 5 秒撤销
            const backup = JSON.parse(JSON.stringify(data));
            try { localStorage.setItem('pipeline-panel-backup', JSON.stringify(backup)); } catch (e) {}
            setData(obj);
            setDrawerId(null);
            toast(t.imported + obj.items.length + t.importedSuffix, () => setData(backup));
          } catch (e) { toast(t.importBad); }
          ev.target.value = '';
        };
        r.readAsText(file);
        ev.target.value = '';
      }
      return h('div', null, [
        h('style', null, css),
        h('div', { className: 'pp-header' }, [
          h('h1', null, t.title, h('small', null, cfg.stations.map(s => s.name).join(' → '))),
          sync.state === 'saving' ? h('span', { className: 'pp-sync' }, t.syncSaving) : null,
          sync.state === 'ok' ? h('span', { className: 'pp-sync' }, t.syncSaved + (sync.at ? ' ' + new Date(sync.at).toLocaleTimeString() : '')) : null,
          sync.state === 'error' ? h('button', { className: 'pp-sync-err', title: t.syncFailedTip, onClick: pushNow }, t.syncFail) : null,
          view === 'ai' ? [
            h('button', { key: 'n', className: 'pp-btn primary', onClick: () => setModal('new') }, t.newCard),
            h('button', { key: 's', className: 'pp-btn', onClick: () => setModal('shelf') }, t.shelfBtn),
            h('button', { key: 'e', className: 'pp-btn', onClick: exportJson }, t.exportData),
            h('button', { key: 'i', className: 'pp-btn', onClick: () => document.getElementById('pp-import').click() }, t.importData),
            h('input', { key: 'f', type: 'file', id: 'pp-import', accept: '.json', style: { display: 'none' }, onChange: importJson }),
          ] : null,
          h('button', { className: 'pp-btn', onClick: () => setView(view === 'user' ? 'ai' : 'user') },
            view === 'user' ? t.toWorkbench : t.toBrief),
        ]),
        view === 'ai' && banner ? h('div', { className: 'pp-banner' }, [
          h('span', { style: { flex: 1 } },
            t.banner1,
            t.bannerSteps.map((s, i) => h('b', { key: i, className: 'pp-b' }, s + (i < t.bannerSteps.length - 1 ? ' → ' : '')))),
          h('button', { className: 'pp-x', onClick: () => {
            setBanner(false);
            try { localStorage.setItem('pipeline-panel-banner-off', '1'); } catch (e) {}
          }, title: t.bannerCloseTitle }, t.bannerClose),
        ]) : null,
        view === 'user'
          ? h(UserView, { data, setData, toast, t, cfg, name, sendToSession, getTargets, subscribeTargets })
          : h(Board, { data, setData, openDetail: setDrawerId, toast, t, cfg }),
        drawerId ? h(Drawer, { data, setData, id: drawerId, onClose: () => setDrawerId(null), toast, t, cfg }) : null,
        modal === 'new' ? h(NewModal, { data, setData, onClose: () => setModal(null), toast, t, cfg }) : null,
        modal === 'shelf' ? h(ShelfModal, { data, setData, onClose: () => setModal(null), toast, t, cfg }) : null,
        msg ? h('div', { className: 'pp-toast' }, [
          msg.text,
          msg.undo ? h('button', { className: 'pp-toast-undo', onClick: () => { const u = msg.undo; clearTimeout(timer.current); setMsg(''); u(); } }, t.undo) : null,
        ]) : null,
      ]);
    }

    /** 贴右边缘的流水线悬浮钮：AI 推单时圆点上的数会变，点开看各站明细 */
    function SideCard({ t, cfg }) {
      const [items, setItems] = useState(null);
      const [open, setOpen] = useState(false);
      useEffect(() => {
        let alive = true;
        const pull = () => pullState(j => { if (alive && j.data && Array.isArray(j.data.items)) setItems(j.data.items); });
        pull();
        const iv = setInterval(pull, 5000);
        return () => { alive = false; clearInterval(iv); };
      }, []);
      const lastKey = cfg.stations[cfg.stations.length - 1].key;
      const active = items ? items.filter(it => normSt(it.station, cfg) !== lastKey) : [];
      if (!items || !active.length) return null;
      const cnt = k => active.filter(it => normSt(it.station, cfg) === k).length;
      const card = h('div', { className: 'pp-side-card' }, [
        h('div', { className: 'pp-side-head' }, [
          h('span', { className: 'pp-side-title' }, t.dockTitle),
          h('button', { className: 'pp-side-x', onClick: () => setOpen(false), title: t.dockTitle }, '›'),
        ]),
        cfg.stations.filter(s => s.key !== lastKey).map(s =>
          h('div', { key: s.key, className: 'pp-side-row' + (cnt(s.key) ? '' : ' dim') }, [
            h('span', { className: 'pp-side-num' }, cnt(s.key)),
            h('span', null, s.name),
          ])),
        h('div', { className: 'pp-side-list' }, active.map(it => {
          const st = cfg.stations.find(s => s.key === normSt(it.station, cfg));
          const days = Math.floor((Date.now() - new Date(it.since || it.date || Date.now())) / 864e5);
          return h('div', { key: it.id, className: 'pp-side-item' }, [
            h('span', { className: 'pp-side-st', style: { '--st-color': st ? st.color : '#3b82f6' } }, st ? st.name : it.station),
            h('span', { className: 'pp-side-goal' }, it.goal),
            days >= 3 ? h('span', { className: 'pp-stall' + (days >= 7 ? ' hot' : '') }, days + t.stallSuffix) : null,
          ]);
        })),
      ]);
      return h('div', { className: 'pp-side' }, open ? [
        card,
        h('div', { key: 'pill', className: 'pp-side-pill', onClick: () => setOpen(false) }, '›'),
      ] : [
        h('div', { key: 'pill', className: 'pp-side-pill', onClick: () => setOpen(true), title: t.dockTitle },
          h('b', null, active.length), '⚡'),
      ]);
    }

    return {
      inject: ['slots', 'locale', 'sessions'],
      apply(ctx) {
        // 界面语言：打开面板时读一次，切换语言后刷新生效（README 边界里说明）
        let lang = 'zh';
        try {
          const act = (ctx.locale.getLocale() || {}).active || 'zh';
          lang = String(act).toLowerCase().indexOf('en') === 0 ? 'en' : 'zh';
        } catch (e) {}
        const cfg = lang === 'en' ? CONFIG_EN : CONFIG_ZH;
        const dict = T[lang] || T.zh;
        // common 组在清单分组标题里显示为「通用 / Common」
        dict.commonGroup = lang === 'en' ? 'Common' : '通用';
        dict.pushedSuffix = lang === 'en' ? '' : '了';
        const name = cfg.assistantName;
        const t = new Proxy(dict, { get: (o, k) => (k in o ? o[k] : T.zh[k] !== undefined ? T.zh[k] : k) });

        // 拍板回复点对点发给会话：默认当前会话；用户可在下拉里挑一个具体会话（retain 到这个会话再 conversation.send）
        function sessionsService() { return ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : null); }
        function listSessionTargets() {
          const sessions = sessionsService();
          if (!sessions || !sessions.list || typeof sessions.list.getSnapshot !== 'function') return [];
          try {
            const snap = sessions.list.getSnapshot();
            const rows = [];
            for (const id of (snap.ids || [])) {
              const r = snap.byId && snap.byId[id];
              if (!r || r.blank) continue;
              rows.push({ id, title: String(r.displayTitle || r.title || id).slice(0, 48), running: !!r.running, updatedAt: r.updatedAt || 0 });
            }
            rows.sort((a, b) => (b.updatedAt - a.updatedAt) || ((b.running ? 1 : 0) - (a.running ? 1 : 0)));
            return rows;
          } catch (e) { return []; }
        }
        function subscribeSessionTargets(cb) {
          const sessions = sessionsService();
          try {
            const off = sessions.list.subscribe(cb);
            return typeof off === 'function' ? off : (off && typeof off.dispose === 'function' ? () => off.dispose() : () => {});
          } catch (e) { return () => {}; }
        }
        function currentSessionId() {
          const sessions = sessionsService();
          if (!sessions) return null;
          try {
            const snap = sessions.list && sessions.list.getSnapshot ? sessions.list.getSnapshot() : null;
            const ids = snap && Array.isArray(snap.ids) ? snap.ids : (snap && snap.byId ? Object.keys(snap.byId) : []);
            for (const id of ids) {
              try {
                const handle = sessions.retainInfo && sessions.retainInfo(id);
                const info = handle && typeof handle.getSnapshot === 'function' ? handle.getSnapshot() : null;
                if (info && info.retainedBy && (info.retainedBy.mainView || 0) > 0) return id;
              } catch (e) {}
            }
          } catch (e) {}
          try {
            const raw = localStorage.getItem('dsh.sessions.current');
            if (raw) {
              const o = JSON.parse(raw);
              const sid = typeof o === 'string' ? o : (o && (o.sessionId || (o.value && o.value.sessionId) || (o.state && o.state.sessionId)));
              if (sid) return sid;
            }
          } catch (e) {}
          return null;
        }
        async function sendToSession(text, targetId) {
          const sessions = sessionsService();
          if (!sessions) throw new Error(t.sendNoSvc);
          const id = targetId || currentSessionId();
          if (!id) throw new Error(t.sendNoSession);
          let ref = null;
          try {
            let sc = typeof sessions.scope === 'function' ? sessions.scope(id) : null;
            if (!sc && typeof sessions.retain === 'function') {
              ref = sessions.retain(id, { source: 'pipelinePanel' });
              if (ref && ref.ready) await ref.ready;
              sc = typeof sessions.scope === 'function' ? sessions.scope(id) : null;
            }
            if (!sc) throw new Error(t.sendNoScope);
            const conv = typeof sc.get === 'function' ? sc.get('conversation') : null;
            if (!conv || typeof conv.send !== 'function') throw new Error(t.sendNoConv);
            await conv.send(String(text));
            return true;
          } finally {
            try { if (ref && typeof ref.release === 'function') ref.release(); } catch (e) {}
          }
        }
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: 'pipeline-panel', order: 50, label: () => dict.sidebarLabel,
        }, PanelIcon));
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: 'pipeline-panel', id: 'pipeline-panel',
        }, () => h(Panel, { t, cfg, name, sendToSession, getTargets: listSessionTargets, subscribeTargets: subscribeSessionTargets })));
        // SideCard（右缘悬浮钮）按用户要求下线：功能代码保留，不注入
      },
    };
  },
});
