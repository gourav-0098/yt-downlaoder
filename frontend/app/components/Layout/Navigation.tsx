import { Home } from 'lucide-react';
import styles from './Navigation.module.css';

export default function Navigation() {
    return (
        <nav className={`glass ${styles.bottomNav}`}>
            <button className={`${styles.navItem} ${styles.active}`}>
                <Home size={24} />
                <span>Home</span>
            </button>
        </nav>
    );
}
