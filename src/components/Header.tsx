import { useState } from "react";
import { NavLink } from "react-router-dom";
import { FaSearch, FaBars, FaTimes } from "react-icons/fa";

import "../styles/Header.css";

const navigation = [
    { label: "Accueil", path: "/" },
    { label: "Découvrir", path: "/discover" },
    { label: "Blog", path: "/blog" },
    { label: "À propos", path: "/about" },
];

export default function Header() {
    const [menuOpen, setMenuOpen] = useState(false);

    return (
        <header className="header">
            <div className="header-container">

                {/* Identité Runelia */}

                <NavLink
                    to="/"
                    className="header-brand"
                    onClick={() => setMenuOpen(false)}
                >
                    <div className="header-brand-name">
                        <span>Runelia</span>
                        <img src="/feather.svg" alt="" />
                    </div>

                    <span className="header-tagline">
                        Univers littéraires
                    </span>
                </NavLink>

                {/* Navigation */}

                <nav
                    id="header-navigation"
                    aria-label="Navigation principale"
                    className={`header-navigation ${
                        menuOpen ? "is-open" : ""
                    }`}
                >
                    {navigation.map((item) => (
                        <NavLink
                            key={item.path}
                            to={item.path}
                            end={item.path === "/"}
                            className={({ isActive }) =>
                                `header-link ${
                                    isActive ? "is-active" : ""
                                }`
                            }
                            onClick={() => setMenuOpen(false)}
                        >
                            {item.label}

                            <img
                                src="/title-star.svg"
                                className="header-link-decoration"
                                alt=""
                            />
                        </NavLink>
                    ))}
                </nav>

                {/* Recherche et logo */}

                <div className="header-actions">

                    <NavLink
                        to="/discover"
                        className="header-search"
                        aria-label="Rechercher un livre"
                        onClick={() => setMenuOpen(false)}
                    >
                        <FaSearch />
                    </NavLink>

                    <span className="header-divider" />

                    <NavLink
                        to="/about"
                        className="header-logo"
                        aria-label="À propos"
                        onClick={() => setMenuOpen(false)}
                    >
                        <img src="/logo.png" alt="TB" />
                    </NavLink>

                    {/* Menu mobile */}

                    <button
                        type="button"
                        className="header-menu-toggle"
                        onClick={() => setMenuOpen(!menuOpen)}
                        aria-label={
                            menuOpen
                                ? "Fermer le menu"
                                : "Ouvrir le menu"
                        }
                        aria-expanded={menuOpen}
                        aria-controls="header-navigation"
                    >
                        {menuOpen ? <FaTimes /> : <FaBars />}
                    </button>

                </div>

            </div>
        </header>
    );
}