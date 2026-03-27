import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import styles from './Header.module.css';

export default function Header() {
    return (
        <header className={styles.header}>
            <Link href="/" className={styles.logoContainer}>
                <Image
                    src="/logo.png"
                    alt="YTDown Logo"
                    width={36}
                    height={36}
                    className={styles.logoImage}
                    priority // Load logo immediately
                />
                <span className={styles.brandName}>YTDown</span>
            </Link>
        </header>
    );
}
