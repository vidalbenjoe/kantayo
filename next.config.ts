import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  rewrites: async () => {
    const supabasePath = process.env.NEXT_PUBLIC_SUPABASE_URL;
    return [
      { source: "/tv", destination: "/tv/index.html" },
      // Local development only. Hosted environments use Supabase's own address.
      ...(supabasePath?.startsWith("/")
        ? [
            {
              source: `${supabasePath}/:path*`,
              destination: `${process.env.SUPABASE_URL}/:path*`,
            },
          ]
        : []),
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
