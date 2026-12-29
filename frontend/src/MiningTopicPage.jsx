import { useEffect } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import MinerRanking from './MinerRanking.jsx'
import { miningTopics } from './miningTopics.js'
import './CoinPage.css'
import './SectionPage.css'
import './Mining.css'

function MiningTopicPage() {
  const { slug } = useParams()
  const topic = miningTopics.find((item) => item.slug === slug)
  const title = topic?.title

  useEffect(() => {
    if (!title) return
    window.scrollTo(0, 0)
    document.title = `${title} | info-chain`
    return () => {
      document.title = 'info-chain'
    }
  }, [title])

  if (!topic) return <Navigate to="/mineria" replace />

  const { image, summary, ranking, sections } = topic

  return (
    <article className="coin section">
      <Link className="coin__link coin__back" to="/mineria">
        ← Volver a minería
      </Link>
      <h1>{title}</h1>
      <p>{summary}</p>
      <figure className="mining-photo">
        <img src={image.src} alt={image.alt} width={image.width} height={image.height} />
        {image.author && (
          <figcaption>
            Foto:{' '}
            <a className="coin__link" href={image.source} target="_blank" rel="noreferrer">
              {image.author}, Wikimedia Commons
            </a>{' '}
            (
            <a
              className="coin__link"
              href="https://creativecommons.org/licenses/by-sa/4.0/deed.es"
              target="_blank"
              rel="noreferrer"
            >
              CC BY-SA 4.0
            </a>
            ), redimensionada
          </figcaption>
        )}
      </figure>
      {ranking && <MinerRanking key={slug} {...ranking} />}
      {sections.map((section) => (
        <section key={section.title}>
          <h2>{section.title}</h2>
          <p>{section.text}</p>
        </section>
      ))}
    </article>
  )
}

export default MiningTopicPage
