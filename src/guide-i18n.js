/* BMS Difficulty V4.2 Guide — ZH / JA / EN switcher + lightbox + TOC scroll-spy */
(() => {
    const STORAGE_KEY = "bms_guide_lang_v1";
    const SUPPORTED = ["zh", "ja", "en"];

    const articleEl = document.getElementById("guideArticle");
    const tocListEl = document.getElementById("tocList");
    const tocNavEl = document.getElementById("tocNav");
    const tocTitleEl = document.getElementById("tocTitle");
    const backBtnEl = document.getElementById("backBtn");
    const brandTitleEl = document.getElementById("brandTitle");
    const mdLinkEl = document.getElementById("mdLink");
    const specLinkEl = document.getElementById("specLink");
    const dlLinkEl = document.getElementById("dlLink");
    const lbEl = document.getElementById("lightbox");
    const lbImgEl = document.getElementById("lightboxImg");
    const langBtns = [...document.querySelectorAll(".lang-switch button[data-lang]")];

    const ZH_TOC = [...tocListEl.querySelectorAll("a")].map((a) => ({
        href: a.getAttribute("href"),
        sub: a.classList.contains("toc-sub"),
        text: a.textContent,
    }));

    const CONTENT = {
        zh: {
            htmlLang: "zh-CN",
            title: document.title,
            backBtn: backBtnEl.textContent,
            brandTitle: brandTitleEl.textContent,
            mdLink: mdLinkEl.textContent,
            specLink: specLinkEl.textContent,
            dlLink: dlLinkEl.textContent,
            tocAria: tocNavEl.getAttribute("aria-label"),
            tocTitle: tocTitleEl.textContent,
            lbAria: lbEl.getAttribute("aria-label"),
            toc: ZH_TOC,
            article: articleEl.innerHTML,
        },

        ja: {
            htmlLang: "ja",
            title: "BMS Difficulty V4.2 ガイド：学習手法・実譜面ケーススタディ・活用マニュアル",
            backBtn: "← 難易度ブラウザへ戻る",
            brandTitle: "BMS Difficulty ガイド & 技術解説",
            mdLink: "Markdown 原文 (ZH) ↗",
            specLink: "V41W 仕様 ↗",
            dlLink: "⬇ 重みダウンロード (2.25 MiB)",
            tocAria: "目次",
            tocTitle: "目次ナビゲーション",
            lbAria: "画像拡大プレビュー",
            toc: [
                { href: "#guide", sub: false, text: "1. 実践活用ガイド" },
                { href: "#g-cols", sub: true, text: "1.1 各列の見方" },
                { href: "#g-recipes", sub: true, text: "1.2 選曲・ランプ更新レシピ 4選" },
                { href: "#g-local", sub: true, text: "1.3 差分作者向けオフライン検証" },
                { href: "#g-sdk", sub: true, text: "1.4 Node / Python SDK" },
                { href: "#method", sub: false, text: "2. V4.1 の学習手法と物理設計" },
                { href: "#m-irt", sub: true, text: "2.1 1,147万件 LR2IR 4ランプ IRT" },
                { href: "#m-gauge", sub: true, text: "2.2 ゲージ物理隔離と #RANK" },
                { href: "#m-sstar", sub: true, text: "2.3 2ストリームと臨界能力 s*" },
                { href: "#m-vibro", sub: true, text: "2.4 7-bit マスク Vibro / Gachi" },
                { href: "#m-arch", sub: true, text: "2.5 スケール保持ネットと量子化" },
                { href: "#cases", sub: false, text: "3. 実譜面ケーススタディ" },
                { href: "#c-neg", sub: true, text: "事例 1：低 T/N・ハード狙い目" },
                { href: "#c-pos", sub: true, text: "事例 2：中盤殺し・ハード難" },
                { href: "#c-vibro", sub: true, text: "事例 3：Vibro vs ガチ押し" },
                { href: "#c-rank", sub: true, text: "事例 4：辛判定 #RANK 0/1" },
                { href: "#c-spec", sub: true, text: "事例 5：ソフラン/地雷/LN/皿" },
                { href: "#c-warn", sub: true, text: "事例 6：誤判定しやすい注意点" },
                { href: "#limits", sub: false, text: "4. 既知の制約とロードマップ" },
            ],
            article: `
        <div class="hero">
            <h1>BMS Difficulty V4.2 ガイド：学習手法・実譜面ケーススタディ・活用マニュアル</h1>
            <p class="muted">現在のサイトと SDK は V4.2 です。微縦連、ズレ、左右の手の配置変化を加え、クリア者の少ない高難度譜面では難易度の下限も学習します。以下の図・検証結果・譜面例は V4.1 時点のもので、現在の表示値と異なる場合があります。</p>
            <p class="subtitle">1,147万件の LR2IR プレイ記録とゲージ物理から設計した 7K EASY / HARD デュアルヘッド推定モデルの仕組み・実譜面検証・実践レシピ</p>
            <div class="meta">
                <span class="chip easy">44 難易度表 · 41,868 譜面</span>
                <span class="chip hard">EASY / HARD 独立デュアルヘッド</span>
                <span class="chip good">2.25 MiB 完全オフライン推論</span>
                <span>MIT ライセンス · 更新 2026-12-15</span>
            </div>

            <div class="pillar-grid">
                <a class="pillar-card" href="#guide">
                    <div class="p-tag">Part 1 · 使い方</div>
                    <h4>実践活用マニュアル</h4>
                    <p>各列の正確な読み方、ランプ更新向けの 4 つの絞り込みレシピ、ブラウザ内オフライン解析、Node / Python SDK の導入方法。</p>
                </a>
                <a class="pillar-card" href="#method">
                    <div class="p-tag">Part 2 · 仕組み</div>
                    <h4>V4.1 コア学習手法</h4>
                    <p>1,147万件の LR2IR 4ランプ IRT、ゲージ入力テンソルの物理隔離、臨界能力ソルバー <em>s*</em>、7-bit Vibro/Gachi 分解とスケール保持ネットワーク。</p>
                </a>
                <a class="pillar-card" href="#cases">
                    <div class="p-tag">Part 3 · 精度検証</div>
                    <h4>6 シナリオ実譜面分析</h4>
                    <p>LR2IR 実測値と照合した約 20 曲の名譜面。低回復、中盤発狂壁、縦連、辛判定、地雷・ソフランからモデルの弱点境界まで網羅。</p>
                </a>
            </div>
        </div>

        <h2 id="guide">1. 実践活用ガイド：選曲・ランプ更新から差分検証・ローカル連携まで</h2>

        <h3 id="g-cols">1.1 ブラウザの各列を正しく読む</h3>
        <p>初期表示は <strong>Stella</strong> 表です。左上の <span class="pill-ui">All charts</span> を押すと、現在の絞り込み条件を維持したまま全 41,868 譜面に切り替えられます。ツールバーの <span class="pill-ui">Columns</span> から <code>Artist</code>・<code>LR2IR (E / H)</code>・<code>Judge</code>・<code>Length</code> などの表示を自由に切り替えでき、列境界のドラッグで幅調整、ダブルクリックで初期幅に戻せます。</p>

        <div class="tbl-wrap">
            <table>
                <thead><tr><th>列名</th><th>意味と実践的な読み方</th></tr></thead>
                <tbody>
                    <tr><td><strong class="ce">EASY</strong></td><td><strong>緑ランプ（EASY ゲージ）推定難易度</strong>。<code>sr1–12</code>（−25〜−14）→ <code>sl0–12</code>（−13〜−1）→ <code>st0–12</code>（0〜12）が 1 本の連続スケールになっており、<code>sl12</code> の 1 つ上が <code>st0</code> です。</td></tr>
                    <tr><td><strong class="ch">HARD</strong></td><td><strong>白ランプ（LR2 HARD ゲージ）推定難易度</strong>。全譜面を HARD 基準で横並びに評価したうえで <code>st</code> スケールへ平行移動した値であり、EASY と混在比較するものではありません。同じ数値でも、白ランプ取得に必要な実力は緑ランプより平均 <strong>約 +3.2 段階</strong> 高い水準です。</td></tr>
                    <tr><td><strong>H−E</strong></td><td><code>HARD − EASY</code> の差分。±0.5 以内なら両ゲージの相対位置が近く、<strong class="hi">緑（≤ −1.2）</strong>は同 EASY 帯の中で白ランプが狙いやすい譜面（低回復・体力系など）、<strong class="lo">赤（≥ +1.2）</strong>は白ランプが格段に厳しい譜面（中盤の局所殺し・高回復発狂・辛判定など）を示します。<strong>差分の大きさがそのままクリア率差になるわけではありません。</strong></td></tr>
                    <tr><td><strong class="amb">琥珀色（アンバー）数値</strong></td><td><code>sr1–st12</code> の範囲外（<code>&lt; sr1</code> または <code>&gt; st12</code>）への外挿推定値です。通常帯より不確実性が高いため、詳細パネルも併せて確認してください。</td></tr>
                    <tr><td><strong>LR2IR (E / H)</strong></td><td>過去の LR2IR プレイヤーのベストランプから IRT で算出した実測参考値です（<span class="pill-ui">Columns</span> で列表示するか、行クリックで右パネルの人数・実測値を確認可能）。</td></tr>
                    <tr><td><strong>TOTAL(T/N)</strong></td><td>譜面の <code>#TOTAL</code> と 1 ノーツあたりの回復基準 <code>T/N = TOTAL ÷ Notes</code>。EASY では PGREAT 1 個で約 <code>1.2 × T/N</code> 回復します。<strong><code>Low T/N</code>（&lt; 0.90×）と <code>High T/N</code>（&gt; 1.25×）は難易度帯ごとの実測中央値に対して動的に判定</strong>します（例：Stella <code>st0+</code> の中央値は <strong>0.200</strong>、通常帯 <strong>0.180–0.250</strong>。ノーツ数が少ない Starlight や低段 Satellite は中央値がより高いため、低難易度譜面の誤判定を防ぎます）。</td></tr>
                    <tr><td><strong>Chart features</strong></td><td>自動付与バッジ：<code>LN / Mixed LN / Light LN</code>、<code>Scratch %</code>、<code>VIBRO</code>、<code>VH JUDGE / HARD JUDGE</code>、<code>Low T/N / High T/N</code>、<code>SOFLAN</code>、<code>Stops</code>、<code>Mines</code>。行をクリックすると正確な割合や判定窓（ms）を閲覧できます。</td></tr>
                </tbody>
            </table>
        </div>

        <h3 id="g-recipes">1.2 よく使う選曲・ランプ更新レシピ 4 選</h3>
        <p><span class="pill-ui">Filters</span> は複数条件の AND 組み合わせに対応（排他条件は自動解除）し、<span class="pill-ui">Min – Max</span> の範囲指定（<code>sl8</code>・<code>st5</code> または数値のみで <code>st</code> 扱い、空欄は無制限）と併用できます：</p>

        <div class="recipe-grid">
            <div class="recipe-card">
                <div class="r-tag">レシピ A · ハード狙い目探し</div>
                <h4>同 EASY 帯で白ランプが通りやすい譜面を探す</h4>
                <p>目的の表（または <span class="pill-ui">All charts</span>）を選択 → 範囲プルダウンを <code>HARD</code> にして目標帯（例：<code>st4</code> – <code>st7</code>）を入力 → <span class="pill-ui">Filters</span> で <strong>H−E ≤ −1.2</strong> + <strong>No LN</strong> + <strong>Has LR2IR estimates</strong> をオン。</p>
                <p class="muted">極端な瞬間殺しが少なく、IR 実測の裏付けもあるハード特攻向け譜面を素早く抽出できます。</p>
            </div>
            <div class="recipe-card">
                <div class="r-tag">レシピ B · 瞬間発狂・地雷回避 / 耐性練</div>
                <h4>「イージーは耐えられるがハードで即落ちする」譜面を洗い出す</h4>
                <p><span class="pill-ui">Filters</span> で <strong>H−E ≥ +1.2</strong> + <strong>Both within sr1–st12</strong> を選択し、<code>H−E</code> 降順にソート。</p>
                <p class="muted">中盤の強烈な発狂壁や高回復ラス殺しを一覧化でき、ハード特攻前の危険回避や瞬間耐性の特訓に便利です。</p>
            </div>
            <div class="recipe-card">
                <div class="r-tag">レシピ C · 純粋な鍵盤地力上げ</div>
                <h4>特殊要素を除いて地力上限を堅実に伸ばす</h4>
                <p><strong>No LN</strong> + <strong>Both within sr1–st12</strong> を選択して <code>EASY</code> 順に表示し、<code>Chart features</code> に <code>Scratch</code> / <code>SOFLAN</code> / <code>VIBRO</code> が付かない譜面を中心に選曲。</p>
                <p class="muted">皿・LN・ソフランの影響を切り離し、純粋な乱打・同時押し地力を測れます。</p>
            </div>
            <div class="recipe-card">
                <div class="r-tag">レシピ D · ギミック・属性別の集中練習</div>
                <h4>辛判定・低回復・ソフラン・地雷をワンクリック抽出</h4>
                <p>目的に応じて <strong>HARD JUDGE / VH JUDGE</strong>、<strong>Low T/N (&lt; 0.90× level median)</strong>、<strong>High T/N (&gt; 1.25× level median)</strong>、<strong>SOFLAN or frequent stops</strong>、<strong>20+ mines</strong>、<strong>Vibro ≥ 12%</strong> を選択。</p>
                <p class="muted"><span class="pill-ui">Columns</span> で <code>Judge</code> や <code>LR2IR (E / H)</code> を表示しておくと比較がさらに快適です。</p>
            </div>
        </div>

        <h3 id="g-local">1.3 譜面・差分作者向け：100% ブラウザ内オフライン解析</h3>
        <p>ヘッダーの <span class="pill-ui">Analyze files</span> / <span class="pill-ui">Open folder</span> をクリックするか、ローカルの <code>.bms / .bme / .bml / .bmx</code> ファイルをページ上へそのままドラッグ＆ドロップしてください。解析と 30 モデルの推論はすべてブラウザ内の Web Worker で完結し（初回のみ <code>2.25 MiB</code> の重みを読み込み）、<strong>譜面データが外部サーバーに送信されることは一切ありません</strong>。</p>

        <div class="callout tip">
            <div class="callout-title">差分調整 A/B テストのコツ</div>
            修正前と修正後の 2 ファイルを<strong>同時にドロップ</strong>し、絶対値の小数第 2 位よりも <code>EASY</code> / <code>HARD</code> の<strong>相対的な変化量</strong>を見るのが効果的です。例えば <code>#TOTAL</code> だけを <code>320</code> から <code>600</code> へ上げると <code>EASY</code> は明確に下がる一方、<code>HARD</code> は厳密に <code>0.00</code> 変化しません。中盤の 5 秒発狂だけを強化すれば、<code>HARD</code> の上昇幅が <code>EASY</code> を大きく上回ります。
        </div>

        <h3 id="g-sdk">1.4 開発者向けローカル SDK と安定版自動更新（PyTorch 不要）</h3>
        <p>トップ右上の <span class="pill-ui">⬇ Model &amp; SDK</span> ボタンから単一重みファイル <a href="models/v42_weights.bin" download="v42_weights.bin"><code>v42_weights.bin</code></a>（<code>2.25 MiB</code>、MIT、<code>SHA-256: ab755251…</code>）を入手でき、依存ゼロの Node.js または NumPy のみの Python で単曲・フォルダ一括解析を実行できます：</p>

<pre># 1. Node.js CLI / SDK（Node 18+、外部 npm 依存なし、約 0.3–0.5s/曲）
git clone https://github.com/KEIZ2924/bms-analyzer.git
cd bms-analyzer
node sdk/js/bms-diff.mjs path/to/chart.bms
node sdk/js/bms-diff.mjs D:\\BMS\\SONGS --json &gt; scores.json
node sdk/js/bms-diff.mjs --update

# 2. Python CLI / SDK（numpy のみ、PyTorch 不要、読込 9.6ms、約 0.13–0.28s/曲）
pip install numpy
python sdk/python/bms_diff.py path/to/chart.bms
python sdk/python/bms_diff.py D:\\BMS\\SONGS --json &gt; scores.json
python sdk/python/bms_diff.py --update</pre>

        <p>サードパーティ製ツールは <a href="models/latest-v42.json" target="_blank" rel="noopener noreferrer"><code>models/latest-v42.json</code></a> を参照することで最新安定版と SHA-256 を自動検証できます。バイナリ形式と移植仕様は <a href="https://github.com/KEIZ2924/bms-analyzer/blob/main/MODEL_SPEC.md" target="_blank" rel="noopener noreferrer"><code>MODEL_SPEC.md</code></a> をご覧ください。</p>

        <h2 id="method">2. V4.1 のコア学習手法と物理モデリング</h2>
        <p>V4.1 の基本思想は<strong>「物理ルールの厳密な組み込み ＋ 大規模プレイヤー実測データ ＋ スケール保持型ニューラルネット」</strong>です。厳密に計算できるゲージ挙動・判定窓（ms）・鍵盤ビット演算を特徴量と入力境界に明示的に組み込み、その上で複雑な配置の総合難易度をニューラルネットに学習させています。</p>

        <figure>
            <img src="docs/assets/fig1_architecture_v41.jpg" alt="V4.1 エンドツーエンド デュアルヘッド物理アーキテクチャと 2.14 MiB オンデバイス推論全体図" data-zoom>
            <figcaption>
                <span><strong>図 1</strong>：V4.1 デュアルヘッド構成、<code>common / easy</code> 入力テンソルの物理隔離、30 モデル Per-Row Int8 量子化推論パイプライン。</span>
                <span class="zoom-hint">クリックで拡大</span>
            </figcaption>
        </figure>

        <h3 id="m-irt">2.1 1,147万件の LR2IR 結合 4 ランプ IRT（学習時のみ使用・推論時は IR 不要）</h3>
        <p>単純なクリア率だけでは譜面の真の難易度は測れません。最上位ランカー 10 人中 9 人がクリアした譜面（90%）は、初級者 500 人中半分がクリアした譜面（50%）より遥かに難しいのが普通です。V4.1 では過去の LR2IR アーカイブから不正記録を除外し、<strong>47,916 プレイヤー × 12,460 譜面 ＝ 11,475,064 件のベストランプ記録</strong>に対して結合 4 ランプ項目反応理論（IRT）を当てはめました：</p>

        <div class="eq">
            <span class="var">P</span>(<span class="var">L<sub>pi</sub></span> ≥ <span class="var">k</span>) <span class="op">=</span> (1 − <span class="var">ε<sub>k</sub></span>) · σ [ <span class="var">a<sub>k</sub></span> (<span class="var">θ<sub>p</sub></span> − <span class="var">b<sub>ik</sub></span>) ]
        </div>

        <ul>
            <li><strong>プレイヤー実力と 4 ランプ閾値の分離</strong>：各プレイヤーは共通の潜在能力 <em>θ<sub>p</sub></em> を持ち、各譜面について <code>EASY / CLEAR / HARD / FC</code> の 4 閾値 <em>b<sub>ik</sub></em> を推定します（識別力 <em>a<sub>k</sub></em> は順に <strong>3.215 / 5.893 / 6.540 / 2.871</strong>、5% ランダムマスク時の行列補完 AUC は <strong>0.899 / 0.944 / 0.963</strong>）；</li>
            <li><strong>28 区分単調較正による Stella 座標への整合</strong>：開発セットの EASY アンカーから 28 区分線形写像 <em>g</em>(·)（−21.5〜10.0 をカバー）を当てはめ、信頼性の高い <code>st0–10</code> における中央値オフセット <strong>Δ<sub>H</sub> = median(<em>b<sub>H</sub></em> − <em>b<sub>E</sub></em>) = +0.6681 SD（≈ 3.2 段階）</strong> を差し引くことで同一目盛上の等価 HARD を定義しました：</li>
        </ul>

        <div class="eq">
            <span class="var">D<sub>E</sub></span> <span class="op">=</span> <span class="var">g</span>(<span class="var">b<sub>E</sub></span>), &nbsp;&nbsp;&nbsp;
            <span class="var">D<sub>H</sub><sup>equiv</sup></span> <span class="op">=</span> <span class="var">g</span>(<span class="var">b<sub>H</sub></span> − 0.6681), &nbsp;&nbsp;&nbsp;
            <span class="var">D<sub>H</sub><sup>ability</sup></span> <span class="op">=</span> <span class="var">g</span>(<span class="var">b<sub>H</sub></span>)
        </div>

        <ul>
            <li><strong>逆分散重み付き教師データ</strong>：EASY はコミュニティ難易度表 7,719 譜面（通常 4,959 ＋ 混合 LN 2,760、50ms 未満の装飾 LN を除外）と高信頼 IRT を合わせた <strong>10,875 譜面</strong>、HARD は達成・未達成ともに 5 人以上かつ <code>SE ≤ 0.95</code> の <strong>8,550 譜面</strong>を用い、<code>0.45² / (0.45² + SE²)</code> で重み付けして学習します。<strong>IRT は学習時の教師ラベル作成にのみ使用しており、新規譜面の推論には <code>.bms</code> ファイル単体しか必要としません。</strong></li>
        </ul>

        <figure>
            <img src="docs/assets/fig2_irt_gauge_physics.jpg" alt="1,147万件 LR2IR 結合 4 ランプ IRT・ゲージ物理曲線・st5+ の乖離構造" data-zoom>
            <figcaption>
                <span><strong>図 2</strong>：1,147万件 LR2IR 結合 4 ランプ IRT スケール、EASY / HARD ゲージ物理応答曲線、および <code>H−E</code> 乖離のメカニズム。</span>
                <span class="zoom-hint">クリックで拡大</span>
            </figcaption>
        </figure>

        <h3 id="m-gauge">2.2 ゲージ入力テンソルの物理隔離 ＋ <code>#RANK</code> 判定窓（ms）</h3>
        <p>LR2 のゲージ仕様では <code>easy_pg = 1.2 · TOTAL / N</code>、<code>hard_pg = 0.1</code>、<code>hard_damage = max{ m(TOTAL), q(N) }</code> となり、<strong><code>TOTAL ≥ 240</code></strong> では <em>m</em>(TOTAL) ≡ 1 のため、TOTAL を増やしても同一譜面の HARD 減少・回復量は変わりません。ニューラルネットが「高難易度譜面ほど TOTAL が大きい」という見かけの相関を誤学習しないよう、V4.1 では入力層で<strong>テンソルを物理的に完全隔離</strong>しています：</p>

        <div class="tbl-wrap">
            <table>
                <thead><tr><th>特徴ストリーム</th><th class="num"><code>common</code> 共通次元（HARD 唯一の入力）</th><th class="num"><code>easy</code> 専用次元（TOTAL・EASY ゲージ）</th><th class="num">EASY 総次元</th></tr></thead>
                <tbody>
                    <tr><td>秒単位ストリーム（固定時間窓）</td><td class="num ch">151</td><td class="num ce">37</td><td class="num">188</td></tr>
                    <tr><td>24-Press イベントストリーム（固定打鍵数）</td><td class="num ch">82</td><td class="num ce">6</td><td class="num">88</td></tr>
                    <tr><td>グローバル統計ストリーム</td><td class="num ch">55</td><td class="num ce">32</td><td class="num">87</td></tr>
                </tbody>
            </table>
        </div>

        <p>HARD ヘッドには <code>easy</code> テンソルが一切渡されないため、<code>TOTAL ≥ 240</code> でのドリフトは構造上 <strong>厳密に 0.00</strong> です。一方 <code>TOTAL &lt; 240</code> や短尺譜面のダメージ補正は <code>common</code> 側の <code>hard_damage</code> 経由で正しく保持されます。さらに <code>#RANK 0..4</code> を LR2 実測のミリ秒半窓（PGREAT <code>8/15/18/21/25 ms</code>、GOOD <code>40/60/100/120/140 ms</code>）へ変換し、<code>1 + c·(100/GD − 1)</code>（EASY <code>c=0.35</code>、HARD <code>c=0.55</code>）でシミュレーション上のミス率へ反映しています。</p>

        <h3 id="m-sstar">2.3 2 ストリーム 4 位相表現と臨界クリア能力ソルバー <em>s*</em></h3>
        <ul>
            <li><strong>秒窓 ＋ 24-Press の相補設計</strong>：秒窓は時間あたりの物量・持久負荷・ゲージ推移を捉え、24-Press は一定打鍵数あたりの速度と運指複雑度を捉えます。推論時は秒窓の開始点を <code>0 / 0.25 / 0.50 / 0.75 s</code> ずらした 4 位相平均を取り、1 秒境界によるブレを解消しています。</li>
            <li><strong>二分探索による臨界能力ソルバー <em>s*</em></strong>：固定実力の仮想プレイヤーでは超高難度で全員ゲージ 2% に張り付いて勾配が失われるため、<code>[0.5, 400.0]</code> の範囲で <strong>18 回の二分探索</strong>を行い、終盤 ≥80% を保つ最小能力（<code>s*_easy</code>）、終盤 20 秒の最低 ≥80%（<code>s*_tail20</code>）、道中最低 ≥50%（<code>s*_wall</code>）を逆算し、<code>cap = s*_easy</code> 固定で適応的ゲージ軌跡を再計算します。</li>
        </ul>

        <h3 id="m-vibro">2.4 7-bit 同時押しマスク：縦連バイブ（Vibro）とガチ押し（Gachi）の分離</h3>
        <p>同じ密度・同じ同時押し数でも、鍵盤配置が固定か毎拍変化するかで体感難易度は数段階変わります：</p>

        <figure class="compact">
            <img src="docs/assets/chord-patterns.svg" alt="同じ8連4個押し：左は固定1357の縦連バイブ、右は毎拍配置が変わるガチ押し" data-zoom>
            <figcaption>
                <span><strong>図 3</strong>：同じ 8 連 4 個押し（計 32 ノーツ・同間隔）。左は固定 1357 でバイブ連打可能（Vibro）、右は毎拍配置が変わり純粋なガチ押し（Gachi）になる。</span>
                <span class="zoom-hint">クリックで拡大</span>
            </figcaption>
        </figure>

        <ul>
            <li><strong>7-bit ビット演算</strong>：各拍の鍵盤配置を 7-bit マスク <em>M<sub>t</sub></em> ∈ [0, 127] に符号化し、重複鍵数 <em>O<sub>t</sub></em> = popcount(<em>M<sub>t</sub></em> ∧ <em>M<sub>t−1</sub></em>)、配置変化量 <em>H<sub>t</sub></em> = popcount(<em>M<sub>t</sub></em> ⊕ <em>M<sub>t−1</sub></em>)、集合類似度 <em>J<sub>t</sub></em> を算出します。</li>
            <li><strong>連続速度ゲート ＋ 21ms あんみつクラスタリング</strong>：隣接間隔 ≤220ms で最大振動重み、220–280ms で滑らかに 0 へ減衰。21ms 以内の別レーン微ズレはあんみつ同時押しとして結合しつつ、同一レーンの連続打鍵は絶対に結合しません。</li>
            <li><strong>3 負荷並列チャンネル（<code>raw / dof / nv</code>）</strong>：有効動作自由度 <em>d</em><sub>eff</sub> = 1.15 + 0.25·max(0, <em>c</em>−4) で換算し、生負荷 <code>raw</code>・自由度換算 <code>dof</code>・非縦連主体負荷 <code>nv</code> を <em>s*</em> とネットへ同時入力。さらに <strong>ソフラン / <code>#STOP</code> / <code>#MINE</code></strong>（実ノーツ ±150ms の危険地雷を含む）チャンネルも組み込んでいます。</li>
        </ul>

        <h3 id="m-arch">2.5 スケール保持型 3 ブランチ構成・Int8 量子化と検証結果</h3>
        <p>通常の <code>±5σ</code> クリッピング・<code>LayerNorm</code>・飽和する <code>BiGRU</code> は超高難度帯の絶対負荷幅を潰してしまうため、V4.1 では滑らかな対数ソフトテイル <code>soft_norm_z(4.5, 2.5)</code> を採用し、強度経路から <code>LayerNorm</code> を除去、多スケール双方向指数移動平均 <strong><code>FreeBiEMA (τ = 2, 6, 16)</code></strong> で <code>BiGRU</code> を置換しました。各ゲージとも <code>FreeConv (0.35) + FreeBiEMA (0.30) + FreeLocalMLP (0.35)</code> の 5-fold アンサンブル（計 30 モデル）を Per-Row Int8 で <strong>2.14 MiB</strong> に圧縮（PyTorch fp32 比 <code>max|Δ| &lt; 0.01</code>、Node/Python 端対端誤差 ≤ 0.025）。</p>

        <div class="tbl-wrap">
            <table>
                <thead><tr><th>V4.1 コア検証項目</th><th class="num">対象数</th><th class="num">実測スコア</th><th>技術的な意味</th></tr></thead>
                <tbody>
                    <tr><td>通常難易度表 開発セット EASY（OOF）</td><td class="num">7,719</td><td class="num hi">MAE 0.521</td><td>共通基準 4,750 譜面で MAE 0.513 の安定精度</td></tr>
                    <tr><td><strong>完全封印 HARD ブラインドテスト</strong>（未学習譜）</td><td class="num">234</td><td class="num hi">MAE 0.614 (r=0.994)</td><td>誤差中央値 0.492、3 段階以上ズレはわずか 2 曲</td></tr>
                    <tr><td>高密度ガチ押し群（HARD）</td><td class="num">848</td><td class="num hi">MAE 0.675</td><td>系統的な過小評価・逆転なし</td></tr>
                    <tr><td>HARD <code>TOTAL ≥ 240</code> 不変性</td><td class="num">全帯域</td><td class="num hi">ドリフト 0.00</td><td>入力テンソル物理隔離により構造保証</td></tr>
                    <tr><td>EASY 4 位相 <code>TOTAL</code> 単調性</td><td class="num">6,408</td><td class="num hi">99.98% 逆転なし</td><td>微弱な逆転 1 例のみ、高 TOTAL ほど EASY 低下</td></tr>
                </tbody>
            </table>
        </div>

        <h2 id="cases">3. 実譜面ケーススタディ（LR2IR 実測値との照合）</h2>
        <p>以下の数値はすべて本サイトの V4.1 データセット（<code>data/charts.json</code>）から直接抽出し、実際の LR2IR 統計と照らし合わせたものです。モデルが「何を理解しているか」と「どこで外しやすいか」を 6 つのシナリオで確認できます。</p>

        <h3 id="c-neg">事例 1：低 <code>TOTAL(T/N)</code>・体力系 ── イージー難・ハード狙い目（<code>H−E ≤ −1.9</code>）</h3>
        <p>回復が渋い一方で配置が均質な譜面は、EASY で一度削られると終盤で 80% まで戻しにくい反面、<code>TOTAL ≥ 240</code> の HARD では低回復の影響を受けず、全体を通して耐えられれば白ランプ帯の中では比較的狙いやすくなります：</p>

        <div class="tbl-wrap">
            <table>
                <thead><tr><th>実譜面（表難易度）</th><th class="num">TOTAL (T/N)</th><th class="num">V4.1 EASY</th><th class="num">V4.1 HARD</th><th class="num">H−E</th><th class="num">LR2IR 実測 (人数 / E / H)</th><th>体感コメント</th></tr></thead>
                <tbody>
                    <tr><td><code>the lost dedicated [life normal]</code> <span class="muted">(st12)</span></td><td class="num">321 (0.075)</td><td class="num ce">st11.96</td><td class="num ch">st9.58</td><td class="num hi">−2.38</td><td class="num">220人 · st13.70 / st9.84</td><td>EASY は 2%→80% 復帰に約 865 PGREAT が必要。一方ハード実測は ~st9.8 で st10–11 層でも突破例が多い</td></tr>
                    <tr><td><code>炎花 - flameflower - [life]</code> <span class="muted">(st8)</span></td><td class="num">580 (0.200)</td><td class="num ce">st8.66</td><td class="num ch">st6.70</td><td class="num hi">−1.96</td><td class="num">394人 · st8.71 / st6.32</td><td>均質な高密度持久譜面。EASY / HARD ともに実測との誤差 0.4 未満</td></tr>
                    <tr><td><code>Seiren [Siren]</code> <span class="muted">(sl11)</span></td><td class="num">376 (0.168)</td><td class="num ce">sl10.69</td><td class="num ch">sl8.48</td><td class="num hi">−2.21</td><td class="num">688人 · sl11.39 / sl9.30</td><td>Satellite 帯を代表する「削られると戻せないが、耐えればハードが軽い」譜面</td></tr>
                    <tr><td><code>Lostlove - maniac -</code> <span class="muted">(★6 / ≡3)</span></td><td class="num">300 (0.175)</td><td class="num ce">sl5.74</td><td class="num ch">sl3.54</td><td class="num hi">−2.20</td><td class="num">9,126人 · sl5.49 / sl3.40</td><td>約 1 万人の IR データに対し、誤差わずか 0.25 / 0.14 段階で一致</td></tr>
                </tbody>
            </table>
        </div>

        <h3 id="c-pos">事例 2：中盤の局所殺し・高回復発狂 ── イージー容易・ハード難（<code>H−E ≥ +1.3</code>）</h3>
        <p>高 TOTAL に強烈な瞬間発狂壁が組み合わさると、EASY は難所を抜けた後に 80% まで余裕で回復できる一方、HARD は数秒の発狂で即閉店します：</p>

        <div class="tbl-wrap">
            <table>
                <thead><tr><th>実譜面（表難易度）</th><th class="num">TOTAL (T/N)</th><th class="num">V4.1 EASY</th><th class="num">V4.1 HARD</th><th class="num">H−E</th><th class="num">LR2IR 実測 (人数 / E / H)</th><th>体感コメント</th></tr></thead>
                <tbody>
                    <tr><td><code>魔法少女になるしかねぇ [ワルプルギスの夜]</code> <span class="muted">(st5)</span></td><td class="num">861 (0.286)</td><td class="num ce">st4.76</td><td class="num ch">st6.30</td><td class="num lo">+1.54</td><td class="num">528人 · st4.55 / st6.58</td><td>教科書どおりの的中（両誤差 ≤ 0.28）。高回復が緑を抑え、瞬間発狂が白を押し上げる</td></tr>
                    <tr><td><code>After Burner [わや]</code> <span class="muted">(st6)</span></td><td class="num">630 (0.206)</td><td class="num ce">st6.69</td><td class="num ch">st8.24</td><td class="num lo">+1.55</td><td class="num">505人 · st5.17 / st8.37</td><td>典型的なハード難譜面。HARD 推定 st8.24 は実測 st8.37 とほぼ一致</td></tr>
                    <tr><td><code>ouroVoros [LAST BOSS]</code> <span class="muted">(st9)</span></td><td class="num">720 (0.261)</td><td class="num ce">st8.35</td><td class="num ch">st9.72</td><td class="num lo">+1.37</td><td class="num">176人 · st6.88 / st10.15</td><td>EASY は約 250 PGREAT で 2%→80% 回復できるが、中盤殺しでハードは <code>the lost dedicated</code> を逆転</td></tr>
                    <tr><td><code>Vorota Collapse [Immortality]</code> <span class="muted">(st12 / dy8)</span></td><td class="num">1050 (0.238)</td><td class="num amb">st12.16</td><td class="num amb">st14.87</td><td class="num lo">+2.71</td><td class="num muted">20人 · サンプル不足</td><td>高 TOTAL ＋ 超高密度発狂壁。HARD はアンバー外挿帯に到達</td></tr>
                    <tr><td><code>Lemuria [Tarvzich]</code> <span class="muted">(st12 / dy8)</span></td><td class="num">1234 (0.270)</td><td class="num ce">st11.76</td><td class="num amb">st14.44</td><td class="num lo">+2.68</td><td class="num muted">26人 · サンプル不足</td><td>同じく dy8 の極悪発狂壁。超高回復で EASY が抑えられ HARD のみ急上昇</td></tr>
                </tbody>
            </table>
        </div>

        <h3 id="c-vibro">事例 3：縦連バイブ（Vibro）vs ガチ押し（Gachi）の切り分け</h3>
        <p>ブラウザ上の VIBRO バッジは同一キーの実連打速度を見ています。5 打連続で同時押し形状が完全一致し、最大間隔が最小間隔の 1.2 倍以内、平均速度が BPM 170 の 16 分（約 88.2 ms/打）以上の区間を抽出し、該当ノーツが全非皿ノーツの 12% 以上あると表示されます（BPM 170 は選曲用の経験則。片手バイブ＋逆手変形の譜面は漏れる場合があります）。</p>
        <p>下表では、V4.1 学習時の重複重み（低速反復や類似形状も含む）と、ウェブの高速固定形状割合（VIBRO バッジ基準）を並べています。いずれもプレイヤー個人の実際の運指までは直接断定できません。</p>

        <div class="tbl-wrap">
            <table>
                <thead><tr><th>実譜面（表難易度）</th><th class="num">モデル重複重み</th><th class="num">Web Vibro</th><th class="num">V4.1 EASY</th><th class="num">V4.1 HARD</th><th class="num">LR2IR 実測 (人数 / E / H)</th><th>診断メモ</th></tr></thead>
                <tbody>
                    <tr><td><code>fragmentation [≡]</code> <span class="muted">(★★3)</span></td><td class="num">33.1%</td><td class="num">42.1%</td><td class="num hi">st5.02</td><td class="num hi">st4.51</td><td class="num">1,126人 · st4.79 / st4.30</td><td><strong>代表的的中例</strong>：高速固定縦連で EASY / HARD とも実測誤差 ~0.2</td></tr>
                    <tr><td><code>夕凪の丘 -Ex-</code> <span class="muted">(★11 / ≡5)</span></td><td class="num">17.1%</td><td class="num">0%</td><td class="num ce">sl8.24</td><td class="num ch">sl8.03</td><td class="num">9,538人 · sl7.73 / sl7.08</td><td>中高難度の連打混じり譜面。縦連による過大評価を抑制</td></tr>
                    <tr><td><code>theme of Maia -maniac-</code> <span class="muted">(★4 / ≡2)</span></td><td class="num">25.1%</td><td class="num">0%</td><td class="num ce">sl3.49</td><td class="num ch">sl3.20</td><td class="num">12,918人 · sl2.93 / sl2.36</td><td>定番の連打譜面。両ゲージとも実測帯域と整合</td></tr>
                    <tr><td><code>アイム・マイヒーロー [ガチオシ・ヒーロー]</code> <span class="muted">(腕11)</span></td><td class="num">53.4%</td><td class="num">0%</td><td class="num ce">st11.07</td><td class="num ch">st9.77</td><td class="num muted">—</td><td><strong>境界事例</strong>：BPM 138 の高密度変形ガチ押し。旧重複重みがやや高いため Web の VIBRO バッジは除去済み</td></tr>
                    <tr><td><code>Bendashtainer! [HEARTLESS]</code> <span class="muted">(腕10 / sn10)</span></td><td class="num">55.6%</td><td class="num">0%</td><td class="num ce">st9.74</td><td class="num amb">st8.39</td><td class="num muted">8人 · サンプル不足</td><td><strong>既知の過小評価</strong>：6 個押しの変形和音で 5 鍵共有（<em>J</em>=5/7≈0.714 &gt; 0.66）となるため HARD を低く見積もる傾向。Web の VIBRO バッジは除去済み</td></tr>
                </tbody>
            </table>
        </div>

        <h3 id="c-rank">事例 4：辛判定（<code>#RANK 0 / 1</code>：VH JUDGE &amp; HARD JUDGE）</h3>
        <p>判定番号を LR2 実測ミリ秒半窓へ変換しているため、「ノーツ数が極端に少ないのに辛判定と低 TOTAL で高難易度に君臨する」特殊譜面も正確に捉えます：</p>

        <div class="tbl-wrap">
            <table>
                <thead><tr><th>実譜面（表難易度）</th><th>判定 / TOTAL (T/N)</th><th class="num">V4.1 EASY</th><th class="num">V4.1 HARD</th><th class="num">LR2IR 実測 (人数 / E / H)</th><th>ポイント</th></tr></thead>
                <tbody>
                    <tr><td><code>MEKKHALA [Another]</code> <span class="muted">(★★4)</span></td><td><strong>VH JUDGE (#RANK 0)</strong> · 170 (0.173)</td><td class="num hi">st5.74</td><td class="num hi">st4.23</td><td class="num">139人 · st5.91 / st3.86</td><td>総ノーツ数わずか <strong>984</strong>。±8/24/40ms の極狭判定 ＋ &lt;240 低 TOTAL 補正を両ヘッドで的確に再現</td></tr>
                    <tr><td><code>四十五年ノ雪桜 [Blossoms]</code> <span class="muted">(sl5)</span></td><td><strong>HARD JUDGE (#RANK 1)</strong> · 274 (0.131)</td><td class="num ce">sl6.06</td><td class="num ch">sl4.42</td><td class="num">1,389人 · sl5.35 / sl4.23</td><td>辛判定＋低回復の複合。HARD sl4.42 は千人超の実測 sl4.23 に肉薄</td></tr>
                    <tr><td><code>ハルトマンの妖怪少女～VirusⅤ [id]</code> <span class="muted">(st5)</span></td><td><strong>HARD JUDGE (#RANK 1)</strong> · 459 (0.200)</td><td class="num ce">st5.67</td><td class="num ch">st4.91</td><td class="num">227人 · st5.51 / st3.82</td><td>辛判定による EASY 上昇を的確に反映（st5.67 vs 5.51）</td></tr>
                </tbody>
            </table>
        </div>
        <p class="muted">同一譜面での反実仮想テスト：<code>the lost dedicated</code> の <code>#RANK</code> を 0→3 へ変更すると厳密単調減少 ── EASY <code>14.19 → 13.32 → 11.96 → 11.64</code>、HARD <code>12.91 → 11.72 → 9.58 → 8.71</code>。</p>

        <h3 id="c-spec">事例 5：ソフラン（SOFLAN）・地雷（Mines）・LN・皿（Scratch）</h3>
        <div class="tbl-wrap">
            <table>
                <thead><tr><th>実譜面（表難易度）</th><th>特殊ギミック</th><th class="num">V4.1 EASY</th><th class="num">V4.1 HARD</th><th class="num">LR2IR 実測 (人数 / E / H)</th><th>参考度</th></tr></thead>
                <tbody>
                    <tr><td><code>Engine [EXPLODE]</code> <span class="muted">(癖5)</span></td><td><strong>125 回停止 ＋ 地雷 684 個</strong></td><td class="num hi">sl4.55</td><td class="num hi">sl5.77</td><td class="num">1,191人 · sl4.29 / sl5.61</td><td>V4.1 で追加した <code>#STOP/#MINE</code> チャンネルの好事例。両誤差 &lt; 0.27</td></tr>
                    <tr><td><code>x-Aria -虎之another-</code> <span class="muted">(sl3 / ★3)</span></td><td><strong>SOFLAN</strong>（BPM 65–130）</td><td class="num ce">sl3.20</td><td class="num ch">sl2.82</td><td class="num">11,325人 · sl2.30 / sl2.28</td><td>定番の倍速ソフラン。認識負荷を妥当に反映</td></tr>
                    <tr><td><code>Blacksphere [SP Another]</code> <span class="muted">(sl0)</span></td><td><strong>Scratch 16.9%</strong></td><td class="num ce">sr12.86</td><td class="num ch">sl1.37</td><td class="num">3,287人 · sl0.37 / sl0.97</td><td>中〜軽度の皿複合譜面は実測に概ね追従</td></tr>
                    <tr><td><code>Jack-the-Ripper◆ [7JackHasCome!]</code> <span class="muted">(癖17)</span></td><td><strong>LN 12.1% / 拘束 46.8%</strong></td><td class="num ce">st4.35</td><td class="num ch">st2.87</td><td class="num">1,974人 · st3.87 / st2.24</td><td>混合 LN は学習対象内であり傾向が一致</td></tr>
                    <tr><td><code>Metropolis [LN-SC]</code> <span class="muted">(癖5)</span></td><td><strong>LN 30.1% / 拘束 66.8% ＋ 皿</strong></td><td class="num amb">sl8.92</td><td class="num amb">sl7.75</td><td class="num">1,331人 · sl4.13 / sl5.05</td><td><strong>個人差の大きい領域</strong>：極端な LN＋皿特化譜面は乖離が大きく参考扱い</td></tr>
                </tbody>
            </table>
        </div>

        <h3 id="c-warn">事例 6：モデルが外しやすい注意点（数値を鵜呑みにしないために）</h3>
        <div class="warn-grid">
            <div class="warn-card">
                <h4>1. ルーレット・暗記系の純粋な癖譜面</h4>
                <p>例：<code>TEST YOUR LUCK (slot machine)</code>（癖19・<code>#RANDOM</code> 分岐）。パーサーは決定論的に第 1 分岐のみを読むため <code>sr5.78 / sr10.75</code> となりますが、LR2IR 157 人実測は <code>sl10.68 / st2.34</code>（17 段階以上の過小評価）。暗記や運要素は統計特徴からは観測できません。</p>
            </div>
            <div class="warn-card">
                <h4>2. 局所スパイクによる個別過大評価</h4>
                <p>例：<code>Alcubierre Drive [INSANE]</code>（sl9）。推定値は <code>EASY sl11.16 / HARD st1.07</code>（<code>H−E = +2.91</code>）ですが、774 人実測は <code>sl10.88 / sl10.22</code>。極端な赤・緑の乖離を見たら詳細パネルの <code>LR2IR estimates</code> を併せて確認するのがおすすめです。</p>
            </div>
            <div class="warn-card">
                <h4>3. st10+ ハード帯の右側打ち切り（希薄領域）</h4>
                <p>Stella 開発セットの <code>st10–12</code> 123 譜面のうち <strong>102 譜面（82.9%）</strong>は HARD クリア者が 5 人未満で学習対象外となり、較正アンカーも <code>st10</code> までです。<code>HARD ≥ st10</code> は外挿領域となるため参考値としてご覧ください。</p>
            </div>
        </div>

        <h2 id="limits">4. 既知の制約と今後のロードマップ（V4.2 → V5.0）</h2>
        <div class="tbl-wrap">
            <table>
                <thead><tr><th>優先度</th><th>開発テーマ</th><th>解決する課題</th></tr></thead>
                <tbody>
                    <tr><td><strong>P0</strong></td><td><code>st10+</code> HARD 右側打ち切り下界損失</td><td>クリア者 0–4 人の超高難度譜面も学習に残し、「多数の上位プレイヤーが挑戦してもほぼ落ちる」片側下界尤度で生存者バイアスを解消</td></tr>
                    <tr><td><strong>P0</strong></td><td>5–7 鍵ガチ押しと純バイブ縦連の完全分離</td><td>左右手分離ゲート・超幾何ランダム重複基準・逐レーン微縦連＆ディレイ特徴を導入し、<code>Bendashtainer!</code> 系の誤減算を根本修正</td></tr>
                    <tr><td><strong>P1</strong></td><td>非物理癖譜面の低信頼警告 ＋ 新ブラインドテスト</td><td><code>#RANDOM</code>・極端な停止・重度 LN＋皿に明示的な信頼度警告を出力し、新曲グループ独立テストと自動回帰検証を整備</td></tr>
                    <tr><td><strong>P2</strong></td><td><strong>V5.0 多次元プレイヤー能力ベクトル IRT</strong></td><td>スカラー能力 <em>θ<sub>p</sub></em> を多次元ベクトル（乱打 / 縦連 / 体力 / LN / 皿 / 認識）へ拡張し、個人差そのものをモデル化</td></tr>
                </tbody>
            </table>
        </div>

        <footer class="doc-foot">
            <span>BMS Difficulty (Model V4.2 · MIT License)</span>
            <span><a href="./">41,868 譜面ブラウザへ戻る</a> · <a href="https://github.com/KEIZ2924/bms-analyzer/blob/main/docs/GUIDE.md" target="_blank" rel="noopener noreferrer">GitHub Markdown 原文 (ZH) ↗</a></span>
        </footer>`,
        },

        en: {
            htmlLang: "en",
            title: "BMS Difficulty V4.2 Guide: Training Methodology, Case Studies & User Manual",
            backBtn: "← Back to Explorer",
            brandTitle: "BMS Difficulty Guide & Tech Overview",
            mdLink: "Markdown (ZH) ↗",
            specLink: "V41W Spec ↗",
            dlLink: "⬇ Download Weights (2.25 MiB)",
            tocAria: "Table of contents",
            tocTitle: "Contents",
            lbAria: "Image zoom preview",
            toc: [
                { href: "#guide", sub: false, text: "1. Practical User Guide" },
                { href: "#g-cols", sub: true, text: "1.1 Reading Every Column" },
                { href: "#g-recipes", sub: true, text: "1.2 Four Filter Recipes" },
                { href: "#g-local", sub: true, text: "1.3 Offline Charter Self-Test" },
                { href: "#g-sdk", sub: true, text: "1.4 Node / Python SDK" },
                { href: "#method", sub: false, text: "2. V4.1 Core Training Method" },
                { href: "#m-irt", sub: true, text: "2.1 11.47M LR2IR 4-Lamp IRT" },
                { href: "#m-gauge", sub: true, text: "2.2 Gauge Isolation & #RANK" },
                { href: "#m-sstar", sub: true, text: "2.3 Dual-Stream & Solver s*" },
                { href: "#m-vibro", sub: true, text: "2.4 7-Bit Vibro vs Gachi" },
                { href: "#m-arch", sub: true, text: "2.5 Scale-Preserving Nets" },
                { href: "#cases", sub: false, text: "3. Real Chart Case Studies" },
                { href: "#c-neg", sub: true, text: "Case 1: Low T/N Friendly HARD" },
                { href: "#c-pos", sub: true, text: "Case 2: Mid-Chart Wall Killers" },
                { href: "#c-vibro", sub: true, text: "Case 3: Vibro vs Gachi" },
                { href: "#c-rank", sub: true, text: "Case 4: Strict #RANK 0/1" },
                { href: "#c-spec", sub: true, text: "Case 5: Soflan/Mines/LN/Scr" },
                { href: "#c-warn", sub: true, text: "Case 6: Known Failure Modes" },
                { href: "#limits", sub: false, text: "4. Limitations & Roadmap" },
            ],
            article: `
        <div class="hero">
            <h1>BMS Difficulty V4.2 Guide: Training Methodology, Real Case Studies &amp; User Manual</h1>
            <p class="muted">The site and SDKs now use V4.2. It adds minijacks, timing offsets and per-hand pattern changes, and learns lower bounds from charts with few clears. The diagrams, benchmark results and chart examples below document V4.1 and may differ from current ratings.</p>
            <p class="subtitle">Built from 11.47M LR2IR player records and explicit gauge physics — understand dual-head 7K EASY / HARD ratings, chart search recipes, offline A/B testing, and local SDKs</p>
            <div class="meta">
                <span class="chip easy">44 Tables · 41,868 Charts</span>
                <span class="chip hard">Independent EASY / HARD Heads</span>
                <span class="chip good">2.25 MiB 100% Offline</span>
                <span>MIT License · Updated 2026-12-15</span>
            </div>

            <div class="pillar-grid">
                <a class="pillar-card" href="#guide">
                    <div class="p-tag">Part 1 · How to Use</div>
                    <h4>Practical User Manual</h4>
                    <p>Decode every column, apply 4 proven filter recipes for lamp hunting, drag-and-drop local charts offline, and plug in the Node.js / Python SDK.</p>
                </a>
                <a class="pillar-card" href="#method">
                    <div class="p-tag">Part 2 · How It Trains</div>
                    <h4>V4.1 Core Training Method</h4>
                    <p>11.47M LR2IR coupled 4-lamp IRT, hard gauge-tensor isolation, critical skill solver <em>s*</em>, 7-bit Vibro/Gachi separation, and scale-preserving networks.</p>
                </a>
                <a class="pillar-card" href="#cases">
                    <div class="p-tag">Part 3 · Accuracy</div>
                    <h4>6 Real-Chart Scenarios</h4>
                    <p>Nearly 20 well-known charts audited against LR2IR empirical clears — covering low recovery, mid-chart walls, vibro, strict judge, mines/soflan, and failure modes.</p>
                </a>
            </div>
        </div>

        <h2 id="guide">1. Practical User Guide: Lamp Hunting, Local A/B Testing &amp; SDKs</h2>

        <h3 id="g-cols">1.1 Reading Every Column in the Explorer</h3>
        <p>The explorer opens on the <strong>Stella</strong> table by default. Click <span class="pill-ui">All charts</span> in the top-left toolbar to expand to all 41,868 7K charts while keeping active filters. Open <span class="pill-ui">Columns</span> to toggle <code>Artist</code>, <code>LR2IR (E / H)</code>, <code>Judge</code>, or <code>Length</code>; drag column edges to resize and double-click an edge to reset.</p>

        <div class="tbl-wrap">
            <table>
                <thead><tr><th>Column</th><th>Exact Meaning &amp; Practical Interpretation</th></tr></thead>
                <tbody>
                    <tr><td><strong class="ce">EASY</strong></td><td><strong>Green lamp (EASY gauge) difficulty</strong>. <code>sr1–12</code> (−25 to −14) → <code>sl0–12</code> (−13 to −1) → <code>st0–12</code> (0 to 12) form one continuous scale, where one step above <code>sl12</code> is <code>st0</code>.</td></tr>
                    <tr><td><strong class="ch">HARD</strong></td><td><strong>White lamp (LR2 HARD gauge) difficulty</strong>. Every chart is ranked strictly against other HARD clears, then shifted back onto the <code>st</code> scale — never mixed with EASY. At the same nominal number, a HARD clear requires roughly <strong>+3.2 levels higher player skill</strong> than an EASY clear.</td></tr>
                    <tr><td><strong>H−E</strong></td><td><code>HARD − EASY</code> offset. Within ±0.5, the two rankings align closely. <strong class="hi">Green (≤ −1.2)</strong> marks charts whose white lamp is unusually approachable relative to their EASY tier (typically low recovery / stamina charts). <strong class="lo">Red (≥ +1.2)</strong> marks harsher white lamps (mid-chart kill walls, high-recovery bursts, strict judge). <strong>This offset does not directly convert into clear-rate differences.</strong></td></tr>
                    <tr><td><strong class="amb">Amber numbers</strong></td><td>Extrapolated predictions outside <code>sr1–st12</code> (<code>&lt; sr1</code> or <code>&gt; st12</code>), carrying higher uncertainty than the main calibrated range.</td></tr>
                    <tr><td><strong>LR2IR (E / H)</strong></td><td>Empirical reference ratings estimated via IRT from historical LR2IR players’ best lamps (enable via <span class="pill-ui">Columns</span>, or click any row to inspect player counts and values in the detail sidebar).</td></tr>
                    <tr><td><strong>TOTAL(T/N)</strong></td><td>Chart <code>#TOTAL</code> and per-note recovery baseline <code>T/N = TOTAL ÷ Notes</code>. An EASY PGREAT recovers ~<code>1.2 × T/N</code>. <strong><code>Low T/N</code> (&lt; 0.90×) and <code>High T/N</code> (&gt; 1.25×) are judged dynamically against each difficulty tier’s empirical median T/N</strong>: e.g., Stella (<code>st0+</code>) has a median of <strong>0.200</strong> (normal band <strong>0.180–0.250</strong>), whereas lighter Starlight / low Satellite tiers have higher typical medians (e.g., ~0.536 at <code>sr6</code>, ~0.324 at <code>sl0</code>), avoiding false flags on lower-star charts.</td></tr>
                    <tr><td><strong>Chart features</strong></td><td>Automatic badges: <code>LN / Mixed LN / Light LN</code>, <code>Scratch %</code>, <code>VIBRO</code>, <code>VH JUDGE / HARD JUDGE</code>, <code>Low T/N / High T/N</code>, <code>SOFLAN</code>, <code>Stops</code>, <code>Mines</code>. Click any row for exact percentages and judge windows in milliseconds.</td></tr>
                </tbody>
            </table>
        </div>

        <h3 id="g-recipes">1.2 Four High-Value Search &amp; Lamp-Hunting Recipes</h3>
        <p><span class="pill-ui">Filters</span> supports multi-condition AND matching (mutually exclusive choices auto-clear) and pairs seamlessly with <span class="pill-ui">Min – Max</span> bounds (enter <code>sl8</code>, <code>st5</code>, or a bare number for <code>st</code>; leave blank for unbounded):</p>

        <div class="recipe-grid">
            <div class="recipe-card">
                <div class="r-tag">Recipe A · Approachable White Lamps</div>
                <h4>Find the friendliest HARD clears in your tier</h4>
                <p>Select a table (or <span class="pill-ui">All charts</span>) → set the range selector to <code>HARD</code> with your target band (e.g. <code>st4</code> – <code>st7</code>) → open <span class="pill-ui">Filters</span> and check <strong>H−E ≤ −1.2</strong> + <strong>No LN</strong> + <strong>Has LR2IR estimates</strong>.</p>
                <p class="muted">Surfaces steady stamina charts with no sudden kill wall and verified LR2IR player consensus.</p>
            </div>
            <div class="recipe-card">
                <div class="r-tag">Recipe B · Spike &amp; Wall Stress Test</div>
                <h4>Spot “survive on EASY, instant fail on HARD” traps</h4>
                <p>Open <span class="pill-ui">Filters</span>, check <strong>H−E ≥ +1.2</strong> + <strong>Both within sr1–st12</strong>, and sort descending by <code>H−E</code>.</p>
                <p class="muted">Pinpoints mid-chart density walls and high-recovery endings — ideal for dodging traps or training burst survival.</p>
            </div>
            <div class="recipe-card">
                <div class="r-tag">Recipe C · Pure 7K Core Skill</div>
                <h4>Strip out gimmicks to build clean keyboard fundamentals</h4>
                <p>Check <strong>No LN</strong> + <strong>Both within sr1–st12</strong>, sort by <code>EASY</code>, and pick charts with clean <code>Chart features</code> (no <code>Scratch</code> / <code>SOFLAN</code> / <code>VIBRO</code>).</p>
                <p class="muted">Keeps scratch, LN, and scroll gimmicks from skewing pure finger-control progression.</p>
            </div>
            <div class="recipe-card">
                <div class="r-tag">Recipe D · Targeted Mechanic Drills</div>
                <h4>Group strict judge, low recovery, soflan, or mines in one click</h4>
                <p>Toggle <strong>HARD JUDGE / VH JUDGE</strong>, <strong>Low T/N (&lt; 0.90× level median)</strong>, <strong>High T/N (&gt; 1.25× level median)</strong>, <strong>SOFLAN or frequent stops</strong>, <strong>20+ mines</strong>, or <strong>Vibro ≥ 12%</strong>.</p>
                <p class="muted">Enable <code>Judge</code> and <code>LR2IR (E / H)</code> under <span class="pill-ui">Columns</span> for side-by-side reference.</p>
            </div>
        </div>

        <h3 id="g-local">1.3 For Charters &amp; Sabun Authors: 100% Offline Browser Analysis</h3>
        <p>Click <span class="pill-ui">Analyze files</span> / <span class="pill-ui">Open folder</span> in the header, or drag and drop local <code>.bms / .bme / .bml / .bmx</code> files anywhere on the page. Parsing and 30-model ensemble inference run entirely inside a local Web Worker (fetching the <code>2.25 MiB</code> weights once); <strong>your chart files never leave your browser</strong>.</p>

        <div class="callout tip">
            <div class="callout-title">Pro Tip: Side-by-Side A/B Chart Tuning</div>
            Drop both the before and after versions <strong>at the same time</strong> and compare their relative delta in <code>EASY</code> and <code>HARD</code> rather than fixating on the second decimal place of a single run. For example, raising <code>#TOTAL</code> from <code>320</code> to <code>600</code> lowers <code>EASY</code> noticeably while keeping <code>HARD</code> strictly unchanged at <code>0.00</code>; adding a 5-second mid-chart spike lifts <code>HARD</code> far more than <code>EASY</code>.
        </div>

        <h3 id="g-sdk">1.4 Local SDKs &amp; Stable Auto-Updates (Zero PyTorch)</h3>
        <p>Click <span class="pill-ui">⬇ Model &amp; SDK</span> in the top-right header to download the single-file weights <a href="models/v42_weights.bin" download="v42_weights.bin"><code>v42_weights.bin</code></a> (<code>2.25 MiB</code>, MIT license, <code>SHA-256: ab755251…</code>), and run single-file or full-folder scoring with zero-dependency Node.js or pure-NumPy Python:</p>

<pre># 1. Node.js CLI / SDK (Node 18+, zero npm dependencies, ~0.3–0.5s/chart)
git clone https://github.com/KEIZ2924/bms-analyzer.git
cd bms-analyzer
node sdk/js/bms-diff.mjs path/to/chart.bms
node sdk/js/bms-diff.mjs D:\\BMS\\SONGS --json &gt; scores.json
node sdk/js/bms-diff.mjs --update

# 2. Python CLI / SDK (NumPy only, no PyTorch, 9.6ms load, ~0.13–0.28s/chart)
pip install numpy
python sdk/python/bms_diff.py path/to/chart.bms
python sdk/python/bms_diff.py D:\\BMS\\SONGS --json &gt; scores.json
python sdk/python/bms_diff.py --update</pre>

        <p>Third-party apps can poll <a href="models/latest-v42.json" target="_blank" rel="noopener noreferrer"><code>models/latest-v42.json</code></a> to verify the latest stable release and SHA-256 checksum. See <a href="https://github.com/KEIZ2924/bms-analyzer/blob/main/MODEL_SPEC.md" target="_blank" rel="noopener noreferrer"><code>MODEL_SPEC.md</code></a> for the binary container format and porting notes.</p>

        <h2 id="method">2. V4.1 Core Training Methodology &amp; Physics Design</h2>
        <p>V4.1 follows three pillars: <strong>hard-coded domain physics + large-scale human clear supervision + scale-preserving neural architectures</strong>. Exact gauge rules, millisecond judge windows, and bitwise chord geometry are built straight into features and tensor boundaries, while neural networks learn holistic pattern difficulty from millions of clear lamps and community tables.</p>

        <figure>
            <img src="docs/assets/fig1_architecture_v41.jpg" alt="V4.1 end-to-end dual-head physics architecture, tensor isolation, and 2.14 MiB on-device deployment" data-zoom>
            <figcaption>
                <span><strong>Figure 1</strong>: V4.1 dual-head architecture, <code>common / easy</code> input tensor hard isolation, and 30-model Per-Row Int8 edge deployment pipeline.</span>
                <span class="zoom-hint">Click to zoom</span>
            </figcaption>
        </figure>

        <h3 id="m-irt">2.1 11.47M Native LR2IR Coupled 4-Lamp IRT (Training Only — Zero Human Data at Inference)</h3>
        <p>Raw clear rate cannot measure difficulty: 9 clears out of 10 top players (90%) is far harder than 250 clears out of 500 beginners (50%). After filtering anomalous accounts from the native LR2IR archive, V4.1 fits a coupled 4-lamp Item Response Theory (IRT) model over <strong>47,916 players × 12,460 charts = 11,475,064 personal-best lamp records</strong>:</p>

        <div class="eq">
            <span class="var">P</span>(<span class="var">L<sub>pi</sub></span> ≥ <span class="var">k</span>) <span class="op">=</span> (1 − <span class="var">ε<sub>k</sub></span>) · σ [ <span class="var">a<sub>k</sub></span> (<span class="var">θ<sub>p</sub></span> − <span class="var">b<sub>ik</sub></span>) ]
        </div>

        <ul>
            <li><strong>Separating player skill from 4 lamp thresholds</strong>: each player shares a latent ability <em>θ<sub>p</sub></em> while each chart has four lamp thresholds <em>b<sub>ik</sub></em> for <code>EASY / CLEAR / HARD / FC</code> (fitted slopes <em>a<sub>k</sub></em> = <strong>3.215, 5.893, 6.540, 2.871</strong>; held-out 5% matrix-completion AUCs = <strong>0.899 / 0.944 / 0.963</strong>).</li>
            <li><strong>28-knot monotonic calibration onto the Stella axis</strong>: a 28-knot piecewise-linear map <em>g</em>(·) aligns EASY anchors across −21.5 to 10.0. Subtracting the median <code>st0–10</code> gap <strong>Δ<sub>H</sub> = median(<em>b<sub>H</sub></em> − <em>b<sub>E</sub></em>) = +0.6681 SD (≈ 3.2 levels)</strong> defines same-scale equivalent HARD difficulty:</li>
        </ul>

        <div class="eq">
            <span class="var">D<sub>E</sub></span> <span class="op">=</span> <span class="var">g</span>(<span class="var">b<sub>E</sub></span>), &nbsp;&nbsp;&nbsp;
            <span class="var">D<sub>H</sub><sup>equiv</sup></span> <span class="op">=</span> <span class="var">g</span>(<span class="var">b<sub>H</sub></span> − 0.6681), &nbsp;&nbsp;&nbsp;
            <span class="var">D<sub>H</sub><sup>ability</sup></span> <span class="op">=</span> <span class="var">g</span>(<span class="var">b<sub>H</sub></span>)
        </div>

        <ul>
            <li><strong>Inverse-variance weighted supervision</strong>: EASY combines 7,719 community table charts (4,959 regular + 2,760 mixed-LN, ignoring &lt;50ms decorative micro-LNs) with reliable IRT targets for <strong>10,875 charts</strong>; HARD uses <strong>8,550 charts</strong> with ≥5 clears, ≥5 non-clears, and <code>SE ≤ 0.95</code>, weighted by <code>0.45² / (0.45² + SE²)</code>. <strong>IRT is used strictly for training labels — predicting any brand-new chart requires only the <code>.bms</code> file itself.</strong></li>
        </ul>

        <figure>
            <img src="docs/assets/fig2_irt_gauge_physics.jpg" alt="11.47M LR2IR coupled 4-lamp IRT scale, EASY/HARD gauge curves, and H-E divergence" data-zoom>
            <figcaption>
                <span><strong>Figure 2</strong>: 11.47M LR2IR 4-lamp IRT scale, EASY/HARD gauge physics response curves, and the <code>H−E</code> divergence mechanism.</span>
                <span class="zoom-hint">Click to zoom</span>
            </figcaption>
        </figure>

        <h3 id="m-gauge">2.2 Hard Gauge-Tensor Isolation + Exact <code>#RANK</code> Millisecond Windows</h3>
        <p>Under LR2 rules, <code>easy_pg = 1.2 · TOTAL / N</code>, <code>hard_pg = 0.1</code>, and <code>hard_damage = max{ m(TOTAL), q(N) }</code>. Whenever <strong><code>TOTAL ≥ 240</code></strong>, <em>m</em>(TOTAL) ≡ 1, so raising TOTAL has zero physical impact on HARD drain or recovery. To prevent neural networks from picking up the spurious correlation that harder charts tend to set higher TOTALs, V4.1 enforces <strong>structural hard tensor isolation</strong> at the input layer:</p>

        <div class="tbl-wrap">
            <table>
                <thead><tr><th>Feature Stream</th><th class="num"><code>common</code> dims (sole HARD input)</th><th class="num"><code>easy</code>-only dims (TOTAL &amp; EASY gauge)</th><th class="num">Total EASY dims</th></tr></thead>
                <tbody>
                    <tr><td>Per-second stream (fixed time slices)</td><td class="num ch">151</td><td class="num ce">37</td><td class="num">188</td></tr>
                    <tr><td>24-Press event stream (fixed action slices)</td><td class="num ch">82</td><td class="num ce">6</td><td class="num">88</td></tr>
                    <tr><td>Global summary stream</td><td class="num ch">55</td><td class="num ce">32</td><td class="num">87</td></tr>
                </tbody>
            </table>
        </div>

        <p>Because the HARD head physically never sees the <code>easy</code> tensor, drift across <code>TOTAL ≥ 240</code> is guaranteed to be <strong>exactly 0.00</strong>, while <code>TOTAL &lt; 240</code> and low-note penalties remain intact via <code>hard_damage</code> inside <code>common</code>. Meanwhile, <code>#RANK 0..4</code> maps directly to real LR2 half-windows (PGREAT <code>8/15/18/21/25 ms</code>, GOOD <code>40/60/100/120/140 ms</code>), scaling simulated miss rate via <code>1 + c·(100/GD − 1)</code> (EASY <code>c=0.35</code>, HARD <code>c=0.55</code>).</p>

        <h3 id="m-sstar">2.3 Dual-Stream 4-Phase Representation &amp; Critical Skill Solver <em>s*</em></h3>
        <ul>
            <li><strong>Complementary Per-Second + 24-Press Streams</strong>: per-second bins capture sustained load, stamina, and gauge trajectories; 24-Press windows capture local speed and fingering complexity per fixed action budget. Inference averages 4 phase offsets (<code>0 / 0.25 / 0.50 / 0.75 s</code>) to eliminate bin-boundary jitter.</li>
            <li><strong>Binary-Search Critical Solver <em>s*</em></strong>: instead of simulating fixed-skill virtual players (who flatline at 2% HP on extreme charts), an <strong>18-step binary search</strong> over <code>[0.5, 400.0]</code> finds the minimum skill needed to finish ≥80% (<code>s*_easy</code>), hold ≥80% over the last 20 s (<code>s*_tail20</code>), and stay ≥50% mid-chart (<code>s*_wall</code>), then replays an adaptive trajectory locked at <code>cap = s*_easy</code>.</li>
        </ul>

        <h3 id="m-vibro">2.4 7-Bit Chord Masks: Separating Vibro from Changing Heavy Chords (Gachi)</h3>
        <p>At identical note density, whether chord shapes repeat or mutate every beat can shift true difficulty by several full levels:</p>

        <figure class="compact">
            <img src="docs/assets/chord-patterns.svg" alt="Identical 8-row 4K chords: fixed 1357 vibro on the left vs changing Gachi chords on the right" data-zoom>
            <figcaption>
                <span><strong>Figure 3</strong>: Identical 8-row 4K chords (32 notes, identical spacing) — fixed 1357 allows wrist vibro (left), while changing shapes every row demands true Gachi chord reading (right).</span>
                <span class="zoom-hint">Click to zoom</span>
            </figcaption>
        </figure>

        <ul>
            <li><strong>7-Bit Bitwise Geometry</strong>: encodes each chord row as a 7-bit mask <em>M<sub>t</sub></em> ∈ [0, 127], computing overlap <em>O<sub>t</sub></em> = popcount(<em>M<sub>t</sub></em> ∧ <em>M<sub>t−1</sub></em>), Hamming transition <em>H<sub>t</sub></em> = popcount(<em>M<sub>t</sub></em> ⊕ <em>M<sub>t−1</sub></em>), and Jaccard similarity <em>J<sub>t</sub></em>.</li>
            <li><strong>Continuous Speed Gate + 21ms Anmitsu Clustering</strong>: full vibro weight for intervals ≤220ms tapering smoothly to 0 across 220–280ms; cross-lane micro-staggers within 21ms cluster as anmitsu chords while never merging same-lane repeats.</li>
            <li><strong>Parallel Load Channels (<code>raw / dof / nv</code>)</strong>: discounts fixed vibro via effective degrees of freedom <em>d</em><sub>eff</sub> = 1.15 + 0.25·max(0, <em>c</em>−4), feeding raw, DoF-adjusted, and non-vibro loads alongside <strong>Soflan / <code>#STOP</code> / <code>#MINE</code></strong> (including high-risk mines within ±150ms of real notes).</li>
        </ul>

        <h3 id="m-arch">2.5 Scale-Preserving 3-Branch Ensemble, Int8 Quantization &amp; Validation</h3>
        <p>Standard <code>±5σ</code> clipping, <code>LayerNorm</code>, and saturating <code>BiGRU</code> layers squash absolute intensity at the top end, preventing clean open-ended extrapolation. V4.1 replaces them with smooth logarithmic soft tails <code>soft_norm_z(4.5, 2.5)</code>, drops <code>LayerNorm</code> on magnitude pathways, and swaps <code>BiGRU</code> for multi-scale bidirectional exponential moving averages <strong><code>FreeBiEMA (τ = 2, 6, 16)</code></strong>. Each head ensembles 5 folds of <code>FreeConv (0.35) + FreeBiEMA (0.30) + FreeLocalMLP (0.35)</code> (30 models total), quantized via Per-Row Int8 into <strong>2.14 MiB</strong> (<code>max|Δ| &lt; 0.01</code> vs PyTorch fp32; end-to-end Node/Python parity ≤ 0.025).</p>

        <div class="tbl-wrap">
            <table>
                <thead><tr><th>V4.1 Core Verification Metric</th><th class="num">Sample Size</th><th class="num">Measured Result</th><th>Engineering Takeaway</th></tr></thead>
                <tbody>
                    <tr><td>Mainstream Table Dev EASY (OOF)</td><td class="num">7,719</td><td class="num hi">MAE 0.521</td><td>Common 4,750 benchmark MAE 0.513 — mature baseline accuracy</td></tr>
                    <tr><td><strong>Sealed Zero-Shot HARD Blind Test</strong> (unseen charts)</td><td class="num">234</td><td class="num hi">MAE 0.614 (r=0.994)</td><td>Median error 0.492; only 2 charts off by ≥3 levels</td></tr>
                    <tr><td>Dense Heavy-Chord Gachi Cohort (HARD)</td><td class="num">848</td><td class="num hi">MAE 0.675</td><td>No systematic collective inversion</td></tr>
                    <tr><td>HARD Gauge <code>TOTAL ≥ 240</code> Invariance</td><td class="num">Full range</td><td class="num hi">0.00 drift</td><td>Structurally guaranteed by tensor isolation</td></tr>
                    <tr><td>EASY 4-Phase <code>TOTAL</code> Monotonicity</td><td class="num">6,408</td><td class="num hi">99.98% monotonic</td><td>Only 1 tiny reversal; higher recovery lowers EASY</td></tr>
                </tbody>
            </table>
        </div>

        <h2 id="cases">3. Real Chart Case Studies (With Empirical LR2IR Benchmarks)</h2>
        <p>All numbers below come straight from this site’s V4.1 catalog (<code>data/charts.json</code>) paired with empirical LR2IR player estimates, highlighting both what V4.1 captures accurately and where its boundaries lie.</p>

        <h3 id="c-neg">Scenario 1: Low <code>TOTAL(T/N)</code> &amp; Stamina — Tough EASY, Approachable HARD (<code>H−E ≤ −1.9</code>)</h3>
        <p>Charts with low per-note recovery and steady density punish any HP dip on EASY (making an 80% finish grueling), while HARD ignores low TOTAL as long as <code>TOTAL ≥ 240</code>:</p>

        <div class="tbl-wrap">
            <table>
                <thead><tr><th>Chart (Table Tier)</th><th class="num">TOTAL (T/N)</th><th class="num">V4.1 EASY</th><th class="num">V4.1 HARD</th><th class="num">H−E</th><th class="num">LR2IR (Players / E / H)</th><th>Takeaway</th></tr></thead>
                <tbody>
                    <tr><td><code>the lost dedicated [life normal]</code> <span class="muted">(st12)</span></td><td class="num">321 (0.075)</td><td class="num ce">st11.96</td><td class="num ch">st9.58</td><td class="num hi">−2.38</td><td class="num">220 · st13.70 / st9.84</td><td>Recovering 2%→80% on EASY takes ~865 PGREATs, whereas HARD sits near ~st9.8 and clears widely among st10–11 players</td></tr>
                    <tr><td><code>炎花 - flameflower - [life]</code> <span class="muted">(st8)</span></td><td class="num">580 (0.200)</td><td class="num ce">st8.66</td><td class="num ch">st6.70</td><td class="num hi">−1.96</td><td class="num">394 · st8.71 / st6.32</td><td>Uniform high-pressure stamina; both heads within 0.4 levels of LR2IR</td></tr>
                    <tr><td><code>Seiren [Siren]</code> <span class="muted">(sl11)</span></td><td class="num">376 (0.168)</td><td class="num ce">sl10.69</td><td class="num ch">sl8.48</td><td class="num hi">−2.21</td><td class="num">688 · sl11.39 / sl9.30</td><td>Classic Satellite “hard to recover on EASY, steady to pass on HARD” example</td></tr>
                    <tr><td><code>Lostlove - maniac -</code> <span class="muted">(★6 / ≡3)</span></td><td class="num">300 (0.175)</td><td class="num ce">sl5.74</td><td class="num ch">sl3.54</td><td class="num hi">−2.20</td><td class="num">9,126 · sl5.49 / sl3.40</td><td>Nearly 10k players on LR2IR; both heads within 0.25 / 0.14 levels</td></tr>
                </tbody>
            </table>
        </div>

        <h3 id="c-pos">Scenario 2: Mid-Chart Kill Walls &amp; High Recovery — Forgiving EASY, Brutal HARD (<code>H−E ≥ +1.3</code>)</h3>
        <p>When high recovery accompanies an intense mid-chart burst wall, EASY rebounds to 80% effortlessly afterward while HARD kills you inside a few seconds:</p>

        <div class="tbl-wrap">
            <table>
                <thead><tr><th>Chart (Table Tier)</th><th class="num">TOTAL (T/N)</th><th class="num">V4.1 EASY</th><th class="num">V4.1 HARD</th><th class="num">H−E</th><th class="num">LR2IR (Players / E / H)</th><th>Takeaway</th></tr></thead>
                <tbody>
                    <tr><td><code>魔法少女になるしかねぇ [ワルプルギスの夜]</code> <span class="muted">(st5)</span></td><td class="num">861 (0.286)</td><td class="num ce">st4.76</td><td class="num ch">st6.30</td><td class="num lo">+1.54</td><td class="num">528 · st4.55 / st6.58</td><td>Textbook dual-head match (≤0.28 error on both); high recovery softens EASY while bursts elevate HARD</td></tr>
                    <tr><td><code>After Burner [わや]</code> <span class="muted">(st6)</span></td><td class="num">630 (0.206)</td><td class="num ce">st6.69</td><td class="num ch">st8.24</td><td class="num lo">+1.55</td><td class="num">505 · st5.17 / st8.37</td><td>Classic HARD killer; predicted HARD st8.24 nearly matches empirical st8.37</td></tr>
                    <tr><td><code>ouroVoros [LAST BOSS]</code> <span class="muted">(st9)</span></td><td class="num">720 (0.261)</td><td class="num ce">st8.35</td><td class="num ch">st9.72</td><td class="num lo">+1.37</td><td class="num">176 · st6.88 / st10.15</td><td>EASY rebounds from 2% in ~250 PGREATs, yet the mid-chart wall pushes HARD past <code>the lost dedicated</code></td></tr>
                    <tr><td><code>Vorota Collapse [Immortality]</code> <span class="muted">(st12 / dy8)</span></td><td class="num">1050 (0.238)</td><td class="num amb">st12.16</td><td class="num amb">st14.87</td><td class="num lo">+2.71</td><td class="num muted">20 · Sparse IR</td><td>High TOTAL + extreme spike wall; HARD enters the amber extrapolated region</td></tr>
                    <tr><td><code>Lemuria [Tarvzich]</code> <span class="muted">(st12 / dy8)</span></td><td class="num">1234 (0.270)</td><td class="num ce">st11.76</td><td class="num amb">st14.44</td><td class="num lo">+2.68</td><td class="num muted">26 · Sparse IR</td><td>Same dy8 wall tier: massive recovery anchors EASY while HARD shoots upward</td></tr>
                </tbody>
            </table>
        </div>

        <h3 id="c-vibro">Scenario 3: Wrist Vibro vs Changing Heavy Chords (Gachi)</h3>
        <p>The web <code>VIBRO</code> badge measures actual per-key strike speed: runs of 5+ strikes with an identical chord mask, max/min gap ratio ≤ 1.2×, and average speed equivalent to 16ths at 170 BPM (~88.2 ms/hit) or faster. Overlapping runs count once, and the badge appears when ≥12% of non-scratch notes qualify (170 BPM is a browsing heuristic; one-hand vibro paired with a changing opposite hand can be missed).</p>
        <p>The table below separates V4.1’s training repeat-weight (which also captures slower repeats and similar shapes) from the web’s fast fixed-shape percentage. Neither column directly observes which physical technique an individual player uses.</p>

        <div class="tbl-wrap">
            <table>
                <thead><tr><th>Chart (Table Tier)</th><th class="num">Model Repeat Wt</th><th class="num">Web Vibro</th><th class="num">V4.1 EASY</th><th class="num">V4.1 HARD</th><th class="num">LR2IR (Players / E / H)</th><th>Diagnostic Note</th></tr></thead>
                <tbody>
                    <tr><td><code>fragmentation [≡]</code> <span class="muted">(★★3)</span></td><td class="num">33.1%</td><td class="num">42.1%</td><td class="num hi">st5.02</td><td class="num hi">st4.51</td><td class="num">1,126 · st4.79 / st4.30</td><td><strong>Signature hit</strong>: fast fixed vibro; both heads within ~0.2 levels of empirical clears</td></tr>
                    <tr><td><code>夕凪の丘 -Ex-</code> <span class="muted">(★11 / ≡5)</span></td><td class="num">17.1%</td><td class="num">0%</td><td class="num ce">sl8.24</td><td class="num ch">sl8.03</td><td class="num">9,538 · sl7.73 / sl7.08</td><td>Mid-high mixed jack chart without density inflation</td></tr>
                    <tr><td><code>theme of Maia -maniac-</code> <span class="muted">(★4 / ≡2)</span></td><td class="num">25.1%</td><td class="num">0%</td><td class="num ce">sl3.49</td><td class="num ch">sl3.20</td><td class="num">12,918 · sl2.93 / sl2.36</td><td>Classic jack chart aligned with empirical tier</td></tr>
                    <tr><td><code>アイム・マイヒーロー [ガチオシ・ヒーロー]</code> <span class="muted">(腕11)</span></td><td class="num">53.4%</td><td class="num">0%</td><td class="num ce">st11.07</td><td class="num ch">st9.77</td><td class="num muted">—</td><td><strong>Boundary watch</strong>: 138 BPM dense changing chords inflate the old repeat weight; web VIBRO badge removed</td></tr>
                    <tr><td><code>Bendashtainer! [HEARTLESS]</code> <span class="muted">(腕10 / sn10)</span></td><td class="num">55.6%</td><td class="num">0%</td><td class="num ce">st9.74</td><td class="num amb">st8.39</td><td class="num muted">8 · Sparse IR</td><td><strong>Known under-rating</strong>: 6K changing chords share 5 keys (<em>J</em>=5/7≈0.714 &gt; 0.66), discounting HARD; web VIBRO badge removed</td></tr>
                </tbody>
            </table>
        </div>

        <h3 id="c-rank">Scenario 4: Strict Judge Windows (<code>#RANK 0 / 1</code>: VH JUDGE &amp; HARD JUDGE)</h3>
        <p>By feeding real LR2 millisecond windows, V4.1 even recognizes sparse charts that climb into Overjoy purely on razor-thin timing windows and low TOTAL:</p>

        <div class="tbl-wrap">
            <table>
                <thead><tr><th>Chart (Table Tier)</th><th>Judge / TOTAL (T/N)</th><th class="num">V4.1 EASY</th><th class="num">V4.1 HARD</th><th class="num">LR2IR (Players / E / H)</th><th>Key Signal</th></tr></thead>
                <tbody>
                    <tr><td><code>MEKKHALA [Another]</code> <span class="muted">(★★4)</span></td><td><strong>VH JUDGE (#RANK 0)</strong> · 170 (0.173)</td><td class="num hi">st5.74</td><td class="num hi">st4.23</td><td class="num">139 · st5.91 / st3.86</td><td>Only <strong>984 notes</strong>, carried to ★★4 by ±8/24/40ms timing + &lt;240 TOTAL penalty — nailed on both heads</td></tr>
                    <tr><td><code>四十五年ノ雪桜 [Blossoms]</code> <span class="muted">(sl5)</span></td><td><strong>HARD JUDGE (#RANK 1)</strong> · 274 (0.131)</td><td class="num ce">sl6.06</td><td class="num ch">sl4.42</td><td class="num">1,389 · sl5.35 / sl4.23</td><td>Strict judge + low recovery combined; HARD sl4.42 hugs 1,389-player IR sl4.23</td></tr>
                    <tr><td><code>ハルトマンの妖怪少女～VirusⅤ [id]</code> <span class="muted">(st5)</span></td><td><strong>HARD JUDGE (#RANK 1)</strong> · 459 (0.200)</td><td class="num ce">st5.67</td><td class="num ch">st4.91</td><td class="num">227 · st5.51 / st3.82</td><td>Accurately captures strict-judge uplift on EASY (st5.67 vs 5.51)</td></tr>
                </tbody>
            </table>
        </div>
        <p class="muted">Same-chart counterfactual: sweeping <code>#RANK</code> from 0 to 3 on <code>the lost dedicated</code> decreases strictly monotonically — EASY <code>14.19 → 13.32 → 11.96 → 11.64</code>, HARD <code>12.91 → 11.72 → 9.58 → 8.71</code>.</p>

        <h3 id="c-spec">Scenario 5: Soflan, Mines, Long Notes (LN) &amp; Scratch</h3>
        <div class="tbl-wrap">
            <table>
                <thead><tr><th>Chart (Table Tier)</th><th>Special Mechanics</th><th class="num">V4.1 EASY</th><th class="num">V4.1 HARD</th><th class="num">LR2IR (Players / E / H)</th><th>Guidance</th></tr></thead>
                <tbody>
                    <tr><td><code>Engine [EXPLODE]</code> <span class="muted">(癖5)</span></td><td><strong>125 stops + 684 mines</strong></td><td class="num hi">sl4.55</td><td class="num hi">sl5.77</td><td class="num">1,191 · sl4.29 / sl5.61</td><td>Strong payoff from V4.1’s <code>#STOP/#MINE</code> channels — both heads within 0.27 levels</td></tr>
                    <tr><td><code>x-Aria -虎之another-</code> <span class="muted">(sl3 / ★3)</span></td><td><strong>SOFLAN</strong> (BPM 65–130)</td><td class="num ce">sl3.20</td><td class="num ch">sl2.82</td><td class="num">11,325 · sl2.30 / sl2.28</td><td>Standard 2× scroll shift; reflects extra reading overhead reasonably</td></tr>
                    <tr><td><code>Blacksphere [SP Another]</code> <span class="muted">(sl0)</span></td><td><strong>Scratch 16.9%</strong></td><td class="num ce">sr12.86</td><td class="num ch">sl1.37</td><td class="num">3,287 · sl0.37 / sl0.97</td><td>Light-to-moderate scratch hybrids track empirical difficulty well</td></tr>
                    <tr><td><code>Jack-the-Ripper◆ [7JackHasCome!]</code> <span class="muted">(癖17)</span></td><td><strong>LN 12.1% / Hold 46.8%</strong></td><td class="num ce">st4.35</td><td class="num ch">st2.87</td><td class="num">1,974 · st3.87 / st2.24</td><td>Mixed-LN charts fall within training coverage and match direction</td></tr>
                    <tr><td><code>Metropolis [LN-SC]</code> <span class="muted">(癖5)</span></td><td><strong>LN 30.1% / Hold 66.8% + Scratch</strong></td><td class="num amb">sl8.92</td><td class="num amb">sl7.75</td><td class="num">1,331 · sl4.13 / sl5.05</td><td><strong>High-variance boundary</strong>: heavy LN + scratch specialist charts diverge widely; treat as rough guidance</td></tr>
                </tbody>
            </table>
        </div>

        <h3 id="c-warn">Scenario 6: Failure-Mode Warnings (When Not to Trust a Single Number)</h3>
        <div class="warn-grid">
            <div class="warn-card">
                <h4>1. Roulette / Quiz / Pure Memorization Gimmicks</h4>
                <p>E.g. <code>TEST YOUR LUCK (slot machine)</code> (癖19, <code>#RANDOM</code> roulette): the parser deterministically follows branch 1 and outputs <code>sr5.78 / sr10.75</code>, while 157 LR2IR players rate it <code>sl10.68 / st2.34</code> (17+ levels off). Statistical features cannot see memorization puzzles.</p>
            </div>
            <div class="warn-card">
                <h4>2. Isolated Local-Spike Overestimation</h4>
                <p>E.g. <code>Alcubierre Drive [INSANE]</code> (sl9): predicted <code>EASY sl11.16 / HARD st1.07</code> (<code>H−E = +2.91</code>) vs 774-player LR2IR <code>sl10.88 / sl10.22</code>. Whenever you see an extreme red/green offset, click the row to cross-check <code>LR2IR estimates</code>.</p>
            </div>
            <div class="warn-card">
                <h4>3. Sparse Right-Censoring Above st10 HARD</h4>
                <p>Out of 123 Stella dev charts in <code>st10–12</code>, <strong>102 (82.9%)</strong> had fewer than 5 HARD clears and were excluded from HARD training, and calibration anchors stop at <code>st10</code>. Treat <code>HARD ≥ st10</code> as an extrapolated estimate.</p>
            </div>
        </div>

        <h2 id="limits">4. Known Limitations &amp; Roadmap (V4.2 → V5.0)</h2>
        <div class="tbl-wrap">
            <table>
                <thead><tr><th>Priority</th><th>Iteration Target</th><th>Core Problem Solved</th></tr></thead>
                <tbody>
                    <tr><td><strong>P0</strong></td><td><code>st10+</code> HARD Right-Censored Lower-Bound Loss</td><td>Retain 0–4 clear extreme charts via one-sided lower-bound likelihood (“many top players tried, almost none cleared”) to eliminate survivorship bias</td></tr>
                    <tr><td><strong>P0</strong></td><td>Decouple 5–7K Heavy Gachi from Pure Vibro + Per-Lane Minijack</td><td>Introduce hand-decoupled vibro gating, hypergeometric overlap baselines, and per-lane minijack/delay channels to fix <code>Bendashtainer!</code>-class under-rating</td></tr>
                    <tr><td><strong>P1</strong></td><td>Low-Confidence Gimmick Flags + Fresh Blind Suite</td><td>Surface explicit confidence warnings for <code>#RANDOM</code>, extreme stops, and heavy LN+scratch charts alongside a fresh song-group blind test</td></tr>
                    <tr><td><strong>P2</strong></td><td><strong>V5.0 Multi-Dimensional Skill Vector IRT</strong></td><td>Expand scalar player ability <em>θ<sub>p</sub></em> into a skill vector (streams / jacks / stamina / LN / scratch / reading) to model individual skill profiles directly</td></tr>
                </tbody>
            </table>
        </div>

        <footer class="doc-foot">
            <span>BMS Difficulty (Model V4.2 · MIT License)</span>
            <span><a href="./">Back to 41,868-Chart Explorer</a> · <a href="https://github.com/KEIZ2924/bms-analyzer/blob/main/docs/GUIDE.md" target="_blank" rel="noopener noreferrer">View GitHub Markdown (ZH) ↗</a></span>
        </footer>`,
        },
    };

    let targets = [];
    let tocLinks = [];

    function bindLightbox() {
        articleEl.querySelectorAll("img[data-zoom]").forEach((img) => {
            img.addEventListener("click", () => {
                lbImgEl.src = img.src;
                lbImgEl.alt = img.alt;
                lbEl.classList.add("open");
            });
        });
    }

    function syncToc() {
        if (!targets.length) return;
        let current = targets[0];
        const cutoff = window.scrollY + 110;
        for (const t of targets) {
            if (t.offsetTop <= cutoff) current = t;
            else break;
        }
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
            current = targets[targets.length - 1];
        }
        tocLinks.forEach((a) => a.classList.toggle("active", current && a.getAttribute("href") === "#" + current.id));
    }

    function rebuildToc(items) {
        tocListEl.innerHTML = items
            .map((it) => `<li><a${it.sub ? ' class="toc-sub"' : ""} href="${it.href}">${it.text}</a></li>`)
            .join("");
        tocLinks = [...tocListEl.querySelectorAll("a[href^='#']")];
        targets = tocLinks.map((a) => document.querySelector(a.getAttribute("href"))).filter(Boolean);
    }

    function setLang(lang, { persist = true, updateUrl = true } = {}) {
        const key = SUPPORTED.includes(lang) ? lang : "zh";
        const pack = CONTENT[key];
        document.documentElement.lang = pack.htmlLang;
        document.title = pack.title;
        backBtnEl.textContent = pack.backBtn;
        brandTitleEl.textContent = pack.brandTitle;
        mdLinkEl.textContent = pack.mdLink;
        specLinkEl.textContent = pack.specLink;
        dlLinkEl.textContent = pack.dlLink;
        tocNavEl.setAttribute("aria-label", pack.tocAria);
        tocTitleEl.textContent = pack.tocTitle;
        lbEl.setAttribute("aria-label", pack.lbAria);
        articleEl.innerHTML = pack.article;
        rebuildToc(pack.toc);
        bindLightbox();
        syncToc();

        langBtns.forEach((btn) => {
            const active = btn.dataset.lang === key;
            btn.classList.toggle("active", active);
            btn.setAttribute("aria-pressed", active ? "true" : "false");
        });

        if (persist) {
            try { localStorage.setItem(STORAGE_KEY, key); } catch {}
        }
        if (updateUrl && history.replaceState) {
            try {
                const u = new URL(location.href);
                u.searchParams.set("lang", key);
                history.replaceState(null, "", u.pathname + u.search + u.hash);
            } catch {}
        }
    }

    function detectInitialLang() {
        try {
            const q = new URLSearchParams(location.search).get("lang")?.toLowerCase();
            if (SUPPORTED.includes(q)) return q;
        } catch {}
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (SUPPORTED.includes(saved)) return saved;
        } catch {}
        const nav = (navigator.language || "").toLowerCase();
        if (nav.startsWith("ja")) return "ja";
        if (nav.startsWith("zh")) return "zh";
        if (nav) return "en";
        return "zh";
    }

    langBtns.forEach((btn) => {
        btn.addEventListener("click", () => setLang(btn.dataset.lang));
    });

    lbEl.addEventListener("click", () => lbEl.classList.remove("open"));
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") lbEl.classList.remove("open");
    });
    window.addEventListener("scroll", syncToc, { passive: true });

    setLang(detectInitialLang(), { persist: false, updateUrl: false });
})();
