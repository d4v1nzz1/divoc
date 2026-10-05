// Public content only. Authorization records and source documents stay outside the web app.
// See apps/cdivoc-web/CONTENT-GUIDE.md before adding material from marketing.
export interface CompanyPhoto {
  id: 'vehicles' | 'interiors' | 'team'
  src: string
  alt: string
  width: number
  height: number
}

// Add actual DIVOC photos cleared for publication when marketing provides them.
// An empty list leaves the company introduction compact, without placeholder imagery.
export const companyPhotos: readonly CompanyPhoto[] = []

export interface PublicTestimonial {
  id: string
  quote: string
  language: string
}

// Only genuine, approved, anonymized quotes. No customer names, companies, logos,
// portraits, job titles, trip details, ratings, or private authorization metadata.
export const testimonials: readonly PublicTestimonial[] = []
