import { Route, Routes } from 'react-router'
import Header from './Header.jsx'
import CryptoPrices from './CryptoPrices.jsx'
import CoinPage from './CoinPage.jsx'
import './App.css'

function App() {
  return (
    <>
      <Header />
      <main>
        <Routes>
          <Route path="/moneda/:id" element={<CoinPage />} />
          <Route path="*" element={<CryptoPrices />} />
        </Routes>
      </main>
    </>
  )
}

export default App
