import { Link } from 'react-router'
import './Header.css'

function Header() {
  return (
    <header className="site-header">
      <p className="site-header__name">
        <Link to="/">info-chain</Link>
      </p>
      <nav className="site-header__nav">
        <Link className="site-header__button" to="/transferencias">
          Transferencias
        </Link>
      </nav>
    </header>
  )
}

export default Header
