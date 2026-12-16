# 初始化

```bash

# 1. 初始化 package.json
npm init -y

# 2. 安装 TypeScript（开发依赖）
npm install -D typescript

# 3. 生成 tsconfig.json 配置文件
npx tsc --init
```

执行完第 4 步会生成一份带大量注释的 `tsconfig.json`。常用的最小配置可以改成这样：

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "commonjs",
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true
  }
}
```

然后建个入口文件、加上编译和运行脚本：

```bash
mkdir src
echo "console.log('Hello TS!');" > src/index.ts
```

在 `package.json` 里加 scripts：

```json
{
  "scripts": {
    "build": "tsc",
    "start": "node dist/index.js",
    "dev": "tsc --watch"
  }
}
```

运行：

```bash
npm run build   # 编译 TS → JS
npm start       # 运行
```

## 小建议

- `strict: true` 一定开着，能避免大量隐性 bug。
- 生产代码用 `tsc` 或打包工具编译成 JS 再跑；开发阶段用 `ts-node`/`tsx` 提速。
