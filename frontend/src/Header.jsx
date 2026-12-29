import { Link } from 'react-router'
import './Header.css'

function Header() {
  return (
    <header className="site-header">
      <p className="site-header__name">
        <Link to="/">info-chain</Link>
      </p>
    </header>
  )
}

export default Header
