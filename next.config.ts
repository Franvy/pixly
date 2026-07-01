import type { NextConfig } from 'next'

// 像素修复已全部在浏览器内完成,无需后端,也不再代理 /api/* 到 Rust 服务。
// 可直接部署到 Vercel(纯前端 / 静态)。
const nextConfig: NextConfig = {}

export default nextConfig
