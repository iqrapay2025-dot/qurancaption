"use client"

import { useEffect } from "react"
import { ErrorShell } from "@/components/ErrorShell"

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[app/error]", error?.digest ?? error?.message ?? "Unknown error", error)
  }, [error])

  return <ErrorShell code="500" title="Something went wrong" body="An unexpected error occurred. Your saved projects are safe. Please try again." onRetry={reset} />
}
