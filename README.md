# 戒烟小队

这是一个可以部署到公网的戒烟小队网页。你可以创建小队，把链接发给同学，大家一起在线查看彼此已经坚持戒烟多久。

## 适合部署到 Render

在 Render 创建服务时选择：

```text
Web Services
```

配置时填写：

```text
Build Command: echo "no build needed"
Start Command: node server.js
```

如果 Render 要求选择运行环境，选：

```text
Node
```

## 本地运行

```bash
node server.js
```

打开：

```text
http://localhost:4173
```

## 产品功能

- 创建一个戒烟小队
- 通过小队码或邀请链接加入
- 每个成员设置自己的戒烟开始时间
- 全队在线查看每个人已坚持多久
- 统计今日无烟人数、共同少抽根数
- 记录“今天抽了/改为无烟”
- 给同学发送鼓励

## 上线方式

这是一个不依赖安装包的 Node 服务，部署平台的启动命令填写：

```bash
node server.js
```

端口使用平台自动提供的 `PORT` 环境变量。

为了让小队数据长期保存，部署时建议设置持久数据目录：

```text
DATA_DIR=/data
```

然后在部署平台给 `/data` 挂载持久磁盘。

## 当前数据说明

小队数据会保存到：

```text
data/teams.json
```

如果部署平台没有持久磁盘，重新部署或重启后数据可能丢失。正式产品建议升级为 Supabase、Postgres 或 Firebase。

## 上传到 GitHub

在 GitHub 新建一个空仓库后，在这个项目文件夹里执行：

```bash
git remote add origin 你的仓库地址
git branch -M main
git push -u origin main
```

然后回到 Render，选择这个 GitHub 仓库进行部署。
