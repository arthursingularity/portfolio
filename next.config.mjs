/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  output: "standalone",
  reactCompiler: true,
  transpilePackages: ["three", "@react-three/fiber", "@react-three/drei"],
  allowedDevOrigins: ["10.0.0.73"],
  typescript: {
    ignoreBuildErrors: false,
  },
  devIndicators: {
    buildActivity: false,
  },
};

export default nextConfig;
