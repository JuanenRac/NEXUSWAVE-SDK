<!-- =============================================================================
NEXUSWAVE-SDK
Copyright (C) JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
GPL-3.0-or-later - see LICENSE
============================================================================= -->

<p align="center">
  <img src="images/NEXUSWAVE_BANNER.svg" alt="NEXUSWAVE-SDK banner" width="100%">
</p>

# NEXUSWAVE-SDK

<p align="center">
  <a href="README.md">English</a> |
  <a href="README_spa.md">Español</a> |
  <a href="README_deu.md">Deutsch</a> |
  <a href="README_fra.md">Français</a> |
  <a href="README_ita.md">Italiano</a> |
  <b>日本語</b> |
  <a href="README_zho.md">简体中文</a> |
  <a href="README_por.md">Português</a>
</p>

### NEXUSWAVE APIのクライアントライブラリ

<p align="center">
  <img src="https://img.shields.io/badge/License-GPL--3.0--or--later-0284c7.svg" alt="License">
  <img src="https://img.shields.io/badge/Version-0.0.7-1d4ed8.svg" alt="Version">
  <img src="https://img.shields.io/badge/Maturity-functional-94a3b8.svg" alt="Maturity">
</p>

---

**現状:** バージョン0.0.7。現時点では、オーディオチェーンの最初の部分があり、自動テストとシミュレーションでのみ確認しています。以下のその他の機能は予定です。実機では何も試していません。

| | |
|---|---|
| テスト | 103 (`unittest`, `node --test`) |

## 概要

NEXUSWAVEは、アナログFM放送を生成、処理、配信、監視、制御するためのノード、サブシステム、ツールからなるモジュール式プラットフォームです。MPXベースバンドを扱い、RFの生成や増幅は行いません。

他のプログラムが文書化されたインターフェースを通じてNEXUSWAVE-SERVERと通信するためのTypeScriptとPythonのライブラリです。API を呼び出し、ノードのメッセージを作成します。サーバーの処理は含みません。 どちらのクライアントも GET /api/v1/chain を厳密に読み取り、サーバーのコードを含む型付きエラーを発生させ、有効なメッセージエンベロープを作成します。確認は模擬サーバーと、開発用コンピューターでの現行の NEXUSWAVE-SERVER（シミュレーションデータ）を使った試験です。どちらも、要求するサーバーには読み取りトークンを送り、イベントソケットを受信できます（TypeScript では、このソケットでのトークン送信に Node.js が必要です）。どちらのクライアントも、この測定値の履歴を全ノードまたは 1 ノード分読み取れます。また、履歴の保存期間の設定、送出ログの読み取り、送信機の出力タイムテーブルと出力設定値の送信（シミュレーションデータでのみ確認）、無音記録の切り替えとノードの RDS ライブテキストの設定もできます。どちらにも主系・予備系チェーン用の呼び出しがあり、系を選ぶだけです。どちらにもノード側の機能があります。ノードのメッセージ、アラーム、チェーンの状態、ノードに送られる命令とその応答、MQTT トピックを扱いますが、ライブラリは命令を実行しません。命令は代役のブローカーで試験しています。どちらのクライアントも、RDSの交通情報と緊急警報（スイッチ、確認、警報の終了、放送ログの警報）およびペアリングと検出のルートにも対応します。受信機では確認していません。

## スクリーンショット

<p align="center">
  <img src="docs/screenshots/sdk-chain-example.png" alt="サーバーに対して実行した examples/chain.py の実際の出力（模擬データ）。" width="100%">
</p>

<p align="center"><em>サーバーに対して実行した examples/chain.py の実際の出力（模擬データ）。</em></p>

## プロジェクトの状況

🟢 完了・検証済み · 🟡 既知の制限付きで動作 · 🟠 一部のみ、または未検証 · 🔴 未対応

| 項目 | 状態 | 意味 |
|---|---|---|
| ソフトウェア | 🟠 | 一部実装済み。オーディオチェーンの状態はシミュレーションで確認済みで、その他の予定機能は未実装です。 |
| テスト | 🟠 | 合成データと代替オブジェクトによる自動テスト。実機、実際のブローカー、ブラウザーでは未確認です。 |
| ハードウェア | 🔴 | 実機では何も動かしていません。 |
| ドキュメント | 🟠 | 8言語のREADMEと初期メモ。コードとともに拡充します。 |

## 予定する範囲

- 型付きTypeScriptクライアント
- 標準ライブラリのみのPythonクライアント
- どちらもNEXUSWAVE-APIで定義されたルートに従う

## アーキテクチャ

<p align="center">
  <img src="images/architecture.svg" alt="NEXUSWAVE-SDK - アーキテクチャ" width="100%">
</p>

主な構成要素: TypeScript client, Python client.

## リポジトリの構成

<p align="center">
  <img src="images/repository-structure.svg" alt="NEXUSWAVE-SDK - リポジトリの構成" width="100%">
</p>

## 使い始める

リポジトリをクローンし、検査とテストを実行します（Python 3.11以降。その他のツールはリポジトリの言語によります）。

```bash
git clone https://github.com/JuanenRac/NEXUSWAVE-SDK.git
cd NEXUSWAVE-SDK
python tools/nexuswave_ci_validate.py
python tools/nexuswave_project_tool.py build-test .
```

## 基本ルール

- ここにあるものは実機で検証していません。結果は文書、テスト、シミュレーターによるものです。
- 重要な保護は物理回路か独立した制御器が担い、どの権限やコマンドでも無効にできません。各ノードは自律性を保ちます。
- ベンチではダミーロードを使うかRF段を接続せず、国の法令を守ってください。

## 関連リポジトリ

**NEXUSWAVE** は独立したリポジトリで構成されています。それぞれに固有のバージョン、テスト、README があります。全体は次のとおりです。

* **[NEXUSWAVE-DOCS](https://github.com/JuanenRac/NEXUSWAVE-DOCS)** - NEXUSWAVEのドキュメント、ブランド、README生成ツール
* **[NEXUSWAVE-CORE](https://github.com/JuanenRac/NEXUSWAVE-CORE)** - NEXUSWAVEの共有コントラクト、モデル、スキーマ
* **[NEXUSWAVE-API](https://github.com/JuanenRac/NEXUSWAVE-API)** - NEXUSWAVEのバージョン管理されたHTTP、WebSocket、MQTTの契約
* **NEXUSWAVE-SDK** (このリポジトリ) - NEXUSWAVE APIのクライアントライブラリ
* **[NEXUSWAVE-TEST](https://github.com/JuanenRac/NEXUSWAVE-TEST)** - NEXUSWAVEのシミュレーター、適合ベクトル、試験ベンチ
* **[NEXUSWAVE-AUDIO-DSP](https://github.com/JuanenRac/NEXUSWAVE-AUDIO-DSP)** - 再利用可能なDSPアルゴリズムとMPX・RDSエンジン
* **[NEXUSWAVE-FIRMWARE](https://github.com/JuanenRac/NEXUSWAVE-FIRMWARE)** - NEXUSWAVEノード共通の組み込みソフトウェア
* **[NEXUSWAVE-NODE-IP-MPX](https://github.com/JuanenRac/NEXUSWAVE-NODE-IP-MPX)** - IP音声からステレオMPXとRDSへ
* **[NEXUSWAVE-NODE-RDS](https://github.com/JuanenRac/NEXUSWAVE-NODE-RDS)** - RDS生成ノード
* **[NEXUSWAVE-NODE-AUDIO-PROCESSOR](https://github.com/JuanenRac/NEXUSWAVE-NODE-AUDIO-PROCESSOR)** - 音声処理と音源冗長化のノード
* **[NEXUSWAVE-NODE-MONITOR](https://github.com/JuanenRac/NEXUSWAVE-NODE-MONITOR)** - 音声・MPX・RDSのモニター兼アナライザー
* **[NEXUSWAVE-NODE-TRANSMITTER-CONTROL](https://github.com/JuanenRac/NEXUSWAVE-NODE-TRANSMITTER-CONTROL)** - 送信機のテレメトリ、アラーム、権限付き制御
* **[NEXUSWAVE-SERVER](https://github.com/JuanenRac/NEXUSWAVE-SERVER)** - NEXUSWAVEのAPIサーバー
* **[NEXUSWAVE-NETWORK](https://github.com/JuanenRac/NEXUSWAVE-NETWORK)** - 転送、検出、安全な通信
* **[NEXUSWAVE-MONITORING](https://github.com/JuanenRac/NEXUSWAVE-MONITORING)** - サーバーのテレメトリ・アラームサービス
* **[NEXUSWAVE-UI](https://github.com/JuanenRac/NEXUSWAVE-UI)** - 共有Webコンポーネントとデザイン規則
* **[NEXUSWAVE-STUDIO](https://github.com/JuanenRac/NEXUSWAVE-STUDIO)** - NEXUSWAVEのWebコンソール
* **[NEXUSWAVE-HMI-LOCAL](https://github.com/JuanenRac/NEXUSWAVE-HMI-LOCAL)** - 操作用のローカルタッチスクリーン
* **[NEXUSWAVE-HMI-NETWORK](https://github.com/JuanenRac/NEXUSWAVE-HMI-NETWORK)** - 作業台や壁に置く独立型の操作パネルです。10.1 インチの ESP32-P4 タッチスクリーンが単独で動作し、Ethernet または Wi-Fi でサーバーに接続します。
* **[NEXUSWAVE-HARDWARE](https://github.com/JuanenRac/NEXUSWAVE-HARDWARE)** - 電子回路、機構、アナログMPX系
* **[NEXUSWAVE-TOOLS](https://github.com/JuanenRac/NEXUSWAVE-TOOLS)** - 試験・診断・保守のユーティリティ
* **[NEXUSWAVE-UPDATER](https://github.com/JuanenRac/NEXUSWAVE-UPDATER)** - コンピューターで NEXUSWAVE を導入・更新
* **[NEXUSWAVE-ANDROID](https://github.com/JuanenRac/NEXUSWAVE-ANDROID)** - Androidでの遠隔操作と監視
* **[NEXUSWAVE-IOS](https://github.com/JuanenRac/NEXUSWAVE-IOS)** - iPhone での遠隔操作と監視
* **[NEXUSWAVE-WATCH-ANDROID](https://github.com/JuanenRac/NEXUSWAVE-WATCH-ANDROID)** - Wear OSウォッチでの状態とアラーム

## 👤 作者

**JuanenRac (Electro Hobby 3D)** · electrohobby3d@gmail.com

## ライセンス

GPL-3.0-or-later。[LICENSE](LICENSE)を参照。第三者のコードを再利用する前にライセンスを確認してください。
