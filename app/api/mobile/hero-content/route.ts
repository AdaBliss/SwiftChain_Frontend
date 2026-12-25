// Local content endpoint for the mobile hero section.
// Serves the exact `MobileHeroContent` contract the platform backend will
// expose, so the client layers (service -> hook -> component) talk to a
// real HTTP endpoint. Point NEXT_PUBLIC_API_URL at the backend to override it.
import { NextResponse } from 'next/server';
import type { MobileHeroContent } from '@/types/mobileHero';

const payload: MobileHeroContent = {
  networkBadge: 'MAINNET V4.0 ACTIVE',
  headline: 'Deliver Anything. Pay Only When It Arrives.',
  subheadline:
    'SwiftChain protects your deliveries using blockchain escrow â€” funds stay locked until delivery is confirmed.',
  primaryCta: { label: 'Secure Your Shipment', href: '/dashboard' },
  secondaryCta: { label: 'See How It Works', href: '#value-props' },
  slides: [
    {
      id: 'escrow',
      networkBadge: 'MAINNET V4.0 ACTIVE',
      headline: 'Deliver Anything. Pay Only When It Arrives.',
      subheadline:
        'SwiftChain protects your deliveries using blockchain escrow — funds stay locked until delivery is confirmed.',
      primaryCta: { label: 'Secure Your Shipment', href: '/dashboard' },
      secondaryCta: { label: 'See How It Works', href: '#value-props' },
    },
    {
      id: 'reputation',
      networkBadge: 'ON-CHAIN REPUTATION',
      headline: 'Drivers You Can Verify.',
      subheadline:
        'Driver reputation scores are read from the Stellar network, so every rating is backed by completed escrow deliveries.',
      primaryCta: { label: 'Browse Drivers', href: '/dashboard' },
      secondaryCta: { label: 'See How It Works', href: '#value-props' },
    },
    {
      id: 'settlement',
      networkBadge: 'STELLAR SETTLEMENT',
      headline: 'Paid On Delivery, Settled In Seconds.',
      subheadline:
        'When delivery is confirmed, escrow releases the payout automatically with a transparent on-chain record.',
      primaryCta: { label: 'Start Shipping', href: '/dashboard' },
      secondaryCta: { label: 'See How It Works', href: '#value-props' },
    },
  ],
};

export async function GET() {
  return NextResponse.json(payload);
}
