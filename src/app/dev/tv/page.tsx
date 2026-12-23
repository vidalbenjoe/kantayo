import type { Metadata } from "next";
import { TvDemo } from "./tv-demo";

export const metadata: Metadata = { title: "TV components" };

export default function TvPage() {
  return <TvDemo />;
}
