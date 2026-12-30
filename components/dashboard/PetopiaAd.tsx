import Link from "next/link";
import Image from "next/image";
import {HomeIcon} from "./HomeIcons";
export default function PetopiaAd(){return <Link href="/petopia" className="home-ad block" aria-label="Discover Petopia — every trail needs a tail"><Image className="home-ad-art" src="/images/dashboard/petopia-ad.png" width={550} height={310} alt=""/><div className="home-ad-shade"/><span className="home-ad-content"><span className="home-ad-copy"><span className="home-ad-title">Every trail<br/>needs a tail.</span><span className="home-ad-cta">Give it a try now <HomeIcon name="chevron" className="h-5 w-5"/></span></span><Image className="home-ad-logo" src="/images/dashboard/petopia-wordmark-dark.svg" width={102} height={31} alt="Petopia"/></span></Link>;}
