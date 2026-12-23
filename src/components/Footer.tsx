import "../styles/Footer.css";

import {
    FaTwitch,
    FaYoutube,
    FaInstagram,
    FaTiktok,
} from "react-icons/fa";

export default function Footer() {
    return (
        <footer className="footer">

            <div className="footer-content">

                {/* Identité */}
                <div className="footer-brand">
                    <div className="footer-name">
                        <h2>Runelia</h2>
                        <img src="/feather.svg" alt="" />
                    </div>

                    <p>
                        Des livres, des univers,
                        <br />
                        et des émotions.
                    </p>
                </div>

                {/* Navigation */}
                <nav className="footer-navigation">
                    <h3>Explorer</h3>

                    <a href="/">Accueil</a>
                    <a href="/discover">Découvrir</a>
                    <a href="/blog">Blog</a>
                    <a href="/about">À propos</a>
                </nav>

                {/* Logo */}
                <div className="footer-logo">
                    <img src="/logo.png" alt="TB" />
                </div>

                {/* Réseaux sociaux */}
                <div className="footer-socials">
                    <h3>Me suivre</h3>

                    <div className="footer-social-icons">
                        <a href="https://twitch.tv/ethra38" aria-label="Twitch">
                            <FaTwitch />
                        </a>

                        <a href="https://youtube.com" aria-label="YouTube">
                            <FaYoutube />
                        </a>

                        <a href="https://instagram.com/ttv.ethra" aria-label="Instagram">
                            <FaInstagram />
                        </a>

                        <a href="https://tiktok.com/ethra384" aria-label="TikTok">
                            <FaTiktok />
                        </a>
                    </div>
                </div>

                {/* Illustration */}
                <div className="footer-artwork">
                    <img src="/livres.png" alt="" />
                </div>

            </div>

            {/* Copyright */}
            <div className="footer-bottom">
                <p>
                    © {new Date().getFullYear()} Runelia —
                    Tous droits réservés.
                </p>

                <span className="footer-separator">|</span>

                <p>Site imaginé par Théa Blachon.</p>
            </div>

        </footer>
    );
}