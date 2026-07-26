# iOS 适配层

后续使用 React Native + Expo 接入照片库、文件系统、系统分享与打印。
排版算法复用 `@idmerger/layout-core`，原生层只处理图片解码和输出编码。

建议能力：

- `expo-image-picker`：选择证件正反面
- `react-native-skia`：按共享坐标渲染
- `expo-sharing` / AirPrint：保存、分享与打印
