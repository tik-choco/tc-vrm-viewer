# VRM Consortium 掲載申請の下書き

TC Avatar の GitHub Issue 申請文を 2 件用意しました。

- VRM 対応アプリの Showcase。[掲載案内](https://vrm.dev/en/site/vrm_application/)
- VRMA 対応アプリ。[掲載案内](https://vrm.dev/en/vrma/)

送信前に、各掲載案内から申請テンプレートの原本を開き、提出先、項目名、必須項目、言語、画像要件を照合してください。以下の項目は下書き用です。原本と公開 URL は未確認です。

## 申請 1　VRM 対応アプリの Showcase

| 項目 | 内容 |
| --- | --- |
| アプリ名 | TC Avatar |
| URL | [TC Avatar](https://tik-choco.github.io/tc-vrm-viewer/) |
| 概要（日本語） | TC Avatar はブラウザーで使える無料の VRM アバタービューアーです。VRM 1.0 と 0.x を開き、名前・作者・ライセンスの情報を読み取れます。モデルは端末上のライブラリに保存し、同じブラウザーで再び開けます。ローカルのファイルは端末内で処理します。 |
| 概要（英語） | TC Avatar is a free browser-based viewer for VRM avatars. Open VRM 1.0 and 0.x files and read the avatar name, authors and license metadata. Save models to a local library and reopen them in the same browser. Local files are processed on your device. |
| 対応の範囲 | `.vrm` の VRM 1.0 と 0.x の読み込み、メタデータの読み取り、ローカルライブラリへの保存と再読み込み。 |
| 動作環境 | Web ブラウザー。3D プレビューには WebGL が必要です。 |
| 価格 | 無料 |
| ライセンスとソース | MIT License。[公開リポジトリ](https://github.com/tik-choco/tc-vrm-viewer) |

## 申請 2　VRMA 対応アプリ

| 項目 | 内容 |
| --- | --- |
| アプリ名 | TC Avatar |
| URL | [TC Avatar](https://tik-choco.github.io/tc-vrm-viewer/) |
| 概要（日本語） | TC Avatar はブラウザーで使える無料の VRM アバタービューアーです。アニメーションタブで VRM Animation（`.vrma`）ファイルを開くと、表示中の VRM 1.0 または 0.x のアバターに適用して再生できます。ローカルのファイルは端末内で処理します。 |
| 概要（英語） | TC Avatar is a free browser-based VRM avatar viewer. Open a VRM Animation (`.vrma`) file in the Animation tab to play it on a VRM 1.0 or 0.x avatar. Local files are processed on your device. |
| 対応の範囲 | VRMA 1.0 の読み込みと再生。確認済みのトラックは、ヒューマノイドのボーン回転と腰（hips）の移動です。 |
| 動作環境 | Web ブラウザー。3D プレビューには WebGL が必要です。 |
| 価格 | 無料 |
| ライセンスとソース | MIT License。[公開リポジトリ](https://github.com/tik-choco/tc-vrm-viewer) |

## テストで確認した範囲

- テスト内で生成した最小の VRM 1.0 と 0.x を読み込み、ヒューマノイドのボーンと名前・作者・ライセンスの情報を取得できました。
- テスト内で生成した VRMA 1.0 を両バージョンのアバターに適用してクリップを作り、再生時の背骨の回転と腰の移動を確認しました。内蔵のサンプルモーションも再生処理を確認しました。
- IndexedDB の代替実装を使い、ライブラリを開き直したときに、保存済みのモデルを一覧から取り出して同じデータで読み込めることを確認しました。ローカルの読み込み、保存と再読み込みのテストでは `fetch` の呼び出しはありませんでした。

## 掲載候補から外した内容

| 内容 | 理由 |
| --- | --- |
| 対応ブラウザーの一覧、3D 描画の見た目、ドラッグ＆ドロップ、PWA とオフライン動作 | 実ブラウザーでの操作や描画を確認していません。 |
| IndexedDB の実ブラウザーでの永続化 | ライブラリの再オープンは代替実装で確認しました。 |
| VRMA の表情や視線のトラック | 自作のアニメーションデータで確認したのはボーンの回転と腰の移動です。 |
| 表情の調整、まばたき、テーマ | この掲載に向けたテストでは、実モデルでの見た目やブラウザーでの動作を確認していません。 |
| GLB や tc-storage バンドル、共有リンク、ライブルーム | 今回は VRM と VRMA に絞り、これらの実ブラウザーでの取り込みや接続は確認していません。 |

## 公開 URL の確認とスクリーンショットの撮り方

1. デスクトップの Web ブラウザーで TC Avatar の公開 URL を開き、ビューアーが表示されることを確認します。[TC Avatar](https://tik-choco.github.io/tc-vrm-viewer/)
2. **モデルファイルを選択**（**Choose a file**）から、掲載画像に使える自作の `.vrm` を開きます。
3. Showcase 用は、**モデル詳細**（**Model Details**）タブを開き、アバター全身とモデル詳細が見える状態で撮影します。ライブラリも画面に収まる場合は、開いたモデルの行を含めます。
4. VRMA 用は、同じモデルを開いたまま **アニメーション**（**Animation**）タブで **.vrma アニメーションを読み込む**（**Load a .vrma animation**）を選び、自作の `.vrma` を読み込みます。動きが分かるポーズで、アバターとアニメーション名、再生操作が見える状態を撮影します。
5. 画像に個人情報が写り込んでいないことを確認し、申請テンプレートが指定する形式と枚数で添付します。
