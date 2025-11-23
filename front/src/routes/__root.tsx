/// <reference types="vite/client" />
import {
  HeadContent,
  Link,
  Scripts,
  createRootRouteWithContext,
} from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools'
import * as React from 'react'
import { DefaultCatchBoundary } from '~/components/DefaultCatchBoundary'
import { NotFound } from '~/components/NotFound'
import appCss from '~/styles/app.css?url'
import { seo } from '~/utils/seo'
import type { AppRouterContext } from '~/router'
import { authClient } from '~/lib/auth-client'
import { fetchDriverStatus } from '~/utils/drivers'

export const Route = createRootRouteWithContext<AppRouterContext>()({
  head: () => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1',
      },
      ...seo({
        title:
          'TanStack Start | Type-Safe, Client-First, Full-Stack React Framework',
        description: `TanStack Start is a type-safe, client-first, full-stack React framework. `,
      }),
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      {
        rel: 'apple-touch-icon',
        sizes: '180x180',
        href: '/apple-touch-icon.png',
      },
      {
        rel: 'icon',
        type: 'image/png',
        sizes: '32x32',
        href: '/favicon-32x32.png',
      },
      {
        rel: 'icon',
        type: 'image/png',
        sizes: '16x16',
        href: '/favicon-16x16.png',
      },
      { rel: 'manifest', href: '/site.webmanifest', color: '#fffff' },
      { rel: 'icon', href: '/favicon.ico' },
    ],
    scripts: [
      {
        src: '/customScript.js',
        type: 'text/javascript',
      },
    ],
  }),
  errorComponent: DefaultCatchBoundary,
  notFoundComponent: () => <NotFound />,
  shellComponent: RootDocument,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html>
      <head>
        <HeadContent />
      </head>
      <body>
        <NavLinks />
        <hr />
        {children}
        <TanStackRouterDevtools position="bottom-right" />
        <Scripts />
      </body>
    </html>
  )
}

function NavLinks() {
  const session = authClient.useSession()
  const userId = session.data?.user.id
  const [isDriver, setIsDriver] = useState(false)

  useEffect(() => {
    if (!userId) {
      setIsDriver(false)
      return
    }

    let cancelled = false
    const load = async () => {
      try {
        const status = await fetchDriverStatus()
        if (!cancelled) {
          setIsDriver(status.isDriver)
        }
      } catch {
        if (!cancelled) {
          setIsDriver(false)
        }
      }
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [userId])

  return (
    <div className="p-2 flex gap-2 text-lg">
      <Link
        to="/"
        activeProps={{
          className: 'font-bold',
        }}
        activeOptions={{ exact: true }}
      >
        Home
      </Link>{' '}
      <Link
        to="/wordobabot"
        activeProps={{
          className: 'font-bold',
        }}
      >
        Wordobabot
      </Link>{' '}
      <Link
        to="/wordobabot2"
        activeProps={{
          className: 'font-bold',
        }}
      >
        Wordobabot 2
      </Link>{' '}
      <Link
        to="/hyougenbot"
        activeProps={{
          className: 'font-bold',
        }}
      >
        Hyougenbot
      </Link>{' '}
      <Link
        to="/cartes"
        activeProps={{
          className: 'font-bold',
        }}
      >
        Cartes
      </Link>{' '}
      {isDriver && (
        <>
          <Link
            to="/mes-livraisons"
            activeProps={{
              className: 'font-bold',
            }}
          >
            Mes livraisons
          </Link>{' '}
        </>
      )}
      <Link
        to="/admin/users"
        activeProps={{
          className: 'font-bold',
        }}
      >
        Admin
      </Link>{' '}
      <Link
        to="/auth"
        activeProps={{
          className: 'font-bold',
        }}
      >
        Auth
      </Link>{' '}
    </div>
  )
}
