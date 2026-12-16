import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Orvexa — your people, all together', description: 'Share moments, discover communities, and stay connected on Orvexa.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
