"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { BlogPostEditor } from "@/components/design/BlogPostEditor";

function NewBlogPostInner() {
  const params = useSearchParams();
  const openAi = params?.get("ai") === "1";
  return <BlogPostEditor openAiByDefault={openAi} />;
}

export default function NewBlogPostPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-muted-foreground">
          Chargement de l&apos;éditeur SEO...
        </div>
      }
    >
      <NewBlogPostInner />
    </Suspense>
  );
}
