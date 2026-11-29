import type { Metadata } from "next"
import { LegalPage } from "@/components/LegalPage"
import ContactForm from "@/components/ContactForm"
import { SocialLinks } from "@/components/SocialLinks"
import { SITE } from "@/lib/site"

export const metadata: Metadata = { title: "Contact", description: "Get help with Aayah Studio.", alternates: { canonical: "/contact" } }

export default function Contact() {
  return (
    <LegalPage title="Contact">
      <section><p>Questions, billing problems or feedback? Send us a message and we will reply by email. You can also write to <a href={`mailto:${SITE.email}`}>{SITE.email}</a>.</p></section>
      <ContactForm />
      <section className="space-y-3 pt-2 [&_div>a]:no-underline [&_div>a]:text-foreground">
        <h2>Follow Aayah Studio</h2>
        <p className="text-sm text-muted-foreground">Connect with us on Instagram, X, and TikTok for daily reflections and new feature updates.</p>
        <SocialLinks showLabels />
      </section>
    </LegalPage>
  )
}
