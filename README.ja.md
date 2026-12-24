# TC Avatar

[English](README.md) · **日本語** · [简体中文](README.zh.md)

TC Avatar は、Web ブラウザーで使える無料の VRM アバタービューアーです。[TC Avatar を開く](https://tik-choco.github.io/tc-vrm-viewer/)

## 対応形式

| 形式 | できること |
| --- | --- |
| VRM 1.0 / 0.x（`.vrm`） | アバターを開き、モデル名・作者・ライセンスの情報を読み取れます。 |
| VRM Animation（`.vrma`） | **アニメーション** タブから VRMA 1.0 のファイルを読み込み、開いている VRM 1.0 または 0.x のアバターで再生できます。テストではヒューマノイドのボーンの回転と腰（hips）の移動を確認しています。 |

**アニメーション** タブでは内蔵のサンプルモーションも再生できます。**ライブラリ** に保存したモデルは、同じブラウザーでビューアーを開き直したときに呼び出せます。ローカルの VRM・VRMA の読み込みや、ライブラリへのモデル保存は端末内で完結します。保存先はブラウザーの IndexedDB です。

自動テストでは、テスト内で生成したモデルとアニメーションを使っています。ファイルの読み込み、ボーンを動かす再生処理、IndexedDB の代替実装を使った保存モデルの再読み込みを確認しています。

## ローカル開発

```bash
npm install
npm run dev
```

開発サーバーが表示したローカル URL をブラウザーで開きます。

```bash
npm test          # 型チェックとテストを実行
npm run build     # 型チェックと本番用ビルド
npm run preview   # 本番用ビルドをローカルでプレビュー
```

GitHub Pages のワークフローは、ビューアーをビルドして `/tc-vrm-viewer/` に公開します。

本番ビルドには Content Security Policy が入り、アプリ自身のスクリプト、WebAssembly、mistlib の Worker だけを実行します。`npm run dev` には適用されないため、スクリプトや Worker を追加したときは `npm run build` と `npm run preview` で確認してください。

## サードパーティライセンス

- MIT License のライブラリは [three.js](https://github.com/mrdoob/three.js)、[@pixiv/three-vrm](https://github.com/pixiv/three-vrm)、[Preact](https://github.com/preactjs/preact) です。
- ISC License のライブラリは [Lucide](https://github.com/lucide-icons/lucide) です。

VRM モデルには、それぞれのモデルのライセンス条件が適用されます。
