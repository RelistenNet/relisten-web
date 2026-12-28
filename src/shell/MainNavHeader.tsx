'use client';

import { Link } from '@timber-js/app/client';
import Flex from '@/ui/base/Flex';
import SecondaryNavBar from './SecondaryNavHeader';
import BrandMark from './BrandMark';
import { usePathname, useRouter } from '@timber-js/app/client';

export default function MainNavHeader() {
  const pathname = usePathname();
  const router = useRouter();

  const onClickNav = () => {
    // trigger RSC refresh if clicking nav again
    if (pathname === '/') {
      router.refresh();
    }
  };

  return (
    <>
      <Flex className="left h-full flex-1 items-center text-lg font-medium whitespace-nowrap max-lg:hidden lg:gap-1.5">
        <Link
          href="/"
          // The line is sized to the brand mark (text-lg).
          className="flex items-center gap-2 text-center tracking-wide"
          prefetch={false}
          onClick={onClickNav}
        >
          <BrandMark />
          RELISTEN
        </Link>
        <SecondaryNavBar />
      </Flex>
      <Flex className="h-full pr-2 font-medium lg:hidden" center>
        <Link href="/" prefetch={false} aria-label="Relisten">
          <BrandMark className="size-7 text-[17px]" />
        </Link>
      </Flex>
    </>
  );
}
