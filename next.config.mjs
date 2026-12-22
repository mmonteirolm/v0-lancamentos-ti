/** @type {import('next').NextConfig} */
// NEXT_PUBLIC_BASE_PATH é definido no build do GitHub Pages com o nome do repositório
// (ex.: /v0-lancamentos-ti). Vazio em desenvolvimento local e em domínio próprio.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? ''

const nextConfig = {
  output: 'export',
  trailingSlash: true,
  basePath,
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
}

export default nextConfig
