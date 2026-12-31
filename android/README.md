# Mili Android 平板版

安裝相同版本的 APK，搭配新版 Android System WebView。最低安裝版本為 Android 8。單機直接點選遊戲，無須網路。解除安裝或清除應用程式資料會刪除進度。

## 兩台平板

連到同一個可信任的私人 Wi-Fi，或讓其中一台連到另一台的熱點。房主按「建房」，客機輸入六位房號按「加入房間」。若搜尋被擋，另填房主畫面上的 IPv4 位址。開啟用戶端隔離的網路可能無法連線。若 Android 詢問區域網路權限，請允許。

房主在支援雙人的遊戲內選擇雙人模式。房主執行模擬器並播放聲音，客機接收畫面並傳送 2P 按鍵。雙方保持 App 在前景。離房或斷線後可用同一房號重新加入仍開啟的房間。房號用來配對，區域網路流量未加密。使用 TCP 及 UDP 28765，無須開放路由器對外連接埠。

## 建置

先依上層 README 準備完整 famicom-web，執行 npm test。Linux 需要 JDK 21、Android SDK Platform 35、Build Tools 35、Python 3、zip。使用自己的簽章金鑰並妥善備份，更新需沿用同一把金鑰且增加 versionCode。下列命令從 android 資料夾執行。

```bash
export BT="$ANDROID_HOME/build-tools/35.0.0"
export PLATFORM="$ANDROID_HOME/platforms/android-35/android.jar"
export STORE="$HOME/mili.p12" APK="$PWD/Mili-FC-Tablet.apk"
read -rs -p 'Keystore password ' MILI_PASS
export MILI_PASS
bash build.sh
unset MILI_PASS
```

## 本機測試

```bash
out=$(mktemp -d)
javac -d "$out" src/LanLink.java tests/LinkTest.java
java -cp "$out" org.bocapp.mili.LinkTest
```

本機測試涵蓋錯誤房號、手動加入、重新加入、UDP 搜尋、畫面資料與按鍵。僅有 loopback 介面時會使用本機 UDP。實機仍需驗證熱點、各廠牌 WebView 及觸控延遲。
