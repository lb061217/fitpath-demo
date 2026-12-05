# FitPath GitHub Pages

步迹 FitPath 的静态 HTTPS 版本，包含自定义运动路线、实时路径模拟、摄像头在框提示和百度地图接入入口。

正式地址：

```text
https://lb061217.github.io/fitpath-demo/
```

## 百度地图

在 `map-config.json` 中填写浏览器端 AK：

```json
{
  "provider": "baidu",
  "configured": true,
  "ak": "你的浏览器端AK",
  "coordinateSystem": "BD-09",
  "mode": "live",
  "message": "百度地图已配置"
}
```

再将 `lb061217.github.io` 加入百度地图开放平台该 AK 的域名白名单。

## 数据说明

GitHub Pages 是静态托管，不包含体适能服务端审核桥接。训练数据只保留在当前浏览器中，可导出 JSON 报告。摄像头画面不会上传。
