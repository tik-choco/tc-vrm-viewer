# TC Avatar

[English](README.md) · **日本語** · [简体中文](README.zh.md)

VRM アバターモデルをブラウザーで素早く表示できる、**プライバシーを重視したビューアー**です。
`.vrm` ファイルを読み込んでメタデータを確認したり、表情をリアルタイムで調整したり、
tc-storage で共有されたモデルを取り込んだりできます。描画は three.js を使って端末内で行います。
ファイルのアップロードは行われず、モデルが端末の外に送信されることはありません。

使用技術は Preact · TypeScript · Vite · three.js / [@pixiv/three-vrm](https://github.com/pixiv/three-vrm) です。

## 主な機能

- 🎭 **すぐにプレビュー** — `.vrm` ファイルをドラッグ＆ドロップするかファイル選択で開き、照明と床面グリッドのあるシーンでモデルをさまざまな角度から確認できます。
- 🙂 **表情の調整** — スライダーでブレンドシェイプをリアルタイムに調整でき、待機中は自動でまばたきします。
- 🗂️ **ローカルライブラリ** — 取り込んだモデルは IndexedDB に保存され、次回はクリックひとつで開けます。
- 🌗 **ライト・ダークテーマ** — 初期設定はライトです。ワンタップで切り替えられ、設定は次回も保持され、3D シーンにも適用されます。
- 🔒 **プライバシーを重視** — モデルの解析と描画はすべてブラウザー内で行います。
- 🤝 **tc-storage との連携** — tc-storage のバンドルから VRM ファイルを取り込んだり、共有ルームから P2P でモデルを受信したりできます。

## はじめに

```bash
npm install
npm run dev
```

コマンドの実行後に表示されるローカル URL をブラウザーで開きます。
ビューアで **Try a sample avatar** を選ぶと、同梱のサンプルをプレビューできます。
自分のモデルを読み込むには、ファイル領域に `.vrm` ファイルをドロップするか、**Choose a file** を選んでください。

### tc-storage のバンドルを取り込む

1. VRM または GLB モデルを含む tc-storage のエクスポート済みバンドル（`.json`）を、左側のサイドバーの **Choose a file** で選択するか、**Drop a model here** にドロップします。
2. **Library** で取り込んだモデルを選択して開きます。

## P2P (mistlib)

1. tc-storage でモデルを共有する相手からルーム ID を入手します。
2. **P2P** タブを開き、**Room ID** に ID を入力して **Join (receive-only)** をクリックします。
3. 相手がそのルームでモデルを共有したら、**Library** でモデルを選択して開きます。

P2P 受信機能は npm パッケージの [`@tik-choco/mistlib`](https://www.npmjs.com/package/@tik-choco/mistlib) を使用しています。
Rust のツールチェーンや個別のビルド手順、非公開リポジトリへのアクセスは不要です。

非対応のブラウザーなどでモジュールを読み込めない場合も、ローカル VRM ファイルの読み込み、
バンドルの取り込み、モデルライブラリ、表情の調整、テーマの切り替えは引き続き使えます。
P2P とストレージのパネルには設定の案内が表示されます。

## スクリプト

```bash
npm run dev       # 開発サーバーを起動
npm test          # 型チェックと単体テストを実行
npm run build     # 型チェックを実行し、dist/ に本番用ビルドを出力
npm run preview   # 本番用ビルドをローカルでプレビュー
```

## デプロイ

`main` にプッシュすると、GitHub Pages のワークフローが起動します。
`VITE_BASE_PATH=/tc-vrm-viewer/` を指定してビルドし、`dist/` を Pages に公開します。
リポジトリの Pages の公開元には「GitHub Actions」を指定します。
`@tik-choco/mistlib` は公開 npm レジストリからインストールされるため、
CI から非公開リポジトリにアクセスする必要はありません。

## サードパーティライセンス

- [three.js](https://github.com/mrdoob/three.js) — MIT License
- [@pixiv/three-vrm](https://github.com/pixiv/three-vrm) — MIT License
- [preact](https://github.com/preactjs/preact) — MIT License
- [lucide](https://github.com/lucide-icons/lucide) — ISC License

このリポジトリにサンプルの VRM モデルは含まれていません。
VRM モデルの利用には、各モデルのライセンス条件が適用されます。
