# 微信小程序适配层

后续使用 Taro 接入微信选图、Canvas 与分享 API。排版坐标直接复用
`@idmerger/layout-core`，平台层只实现图片解码、Canvas 渲染和文件保存。

建议接口：

- `pickImage(side)`：调用 `wx.chooseMedia`
- `renderLayout(layout, sources)`：把共享坐标绘制到小程序 Canvas
- `saveAndShare(file)`：保存临时文件并唤起分享
