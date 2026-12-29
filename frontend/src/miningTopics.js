import equiposImg from './assets/mineria-equipos.jpg'
import granjasImg from './assets/mineria-granjas.jpg'

/** Secciones de minería: cada una es una tarjeta en /mineria y una página en /mineria/:slug. */
export const miningTopics = [
  {
    slug: 'equipos',
    title: 'Equipos de minería',
    summary: 'Qué máquinas se usan para minar y en qué fijarse al compararlas.',
    image: {
      src: equiposImg,
      width: 1280,
      height: 720,
      alt: 'Dos equipos ASIC AvalonMiner A10 vistos de atrás y de frente, con sus ventiladores',
      author: 'Canaan',
      source: 'https://commons.wikimedia.org/wiki/File:Canaan_AvalonMiner_A10_Bitcoin_Mining_Machines.jpg',
    },
    sections: [
      {
        title: 'ASIC',
        text: 'Son máquinas fabricadas para un solo algoritmo de hash, como SHA-256 en Bitcoin. Son las más eficientes, pero no sirven para otra tarea y hacen mucho ruido y calor.',
      },
      {
        title: 'GPU',
        text: 'Las tarjetas gráficas rinden menos que un ASIC, pero son más flexibles: permiten cambiar de moneda y se pueden revender o usar para otras cosas.',
      },
      {
        title: 'CPU',
        text: 'El procesador de una computadora común solo es competitivo en monedas pensadas para eso, como Monero, que usa el algoritmo RandomX.',
      },
      {
        title: 'En qué fijarse',
        text: 'Lo principal es la tasa de hash (cuántos cálculos hace por segundo), el consumo en vatios y la eficiencia, que en los ASIC de Bitcoin se mide en julios por terahash (J/TH): cuanto más baja, mejor.',
      },
    ],
  },
  {
    slug: 'granjas',
    title: 'Granjas de minería',
    summary: 'Cómo funcionan los lugares donde trabajan miles de equipos a la vez.',
    image: {
      src: granjasImg,
      width: 1280,
      height: 960,
      alt: 'Pasillo de una granja de minería con estantes llenos de equipos y cables a ambos lados',
      author: 'MikeBogosian',
      source: 'https://commons.wikimedia.org/wiki/File:Argo_Blockchain_Mirabel_Facility.jpg',
    },
    sections: [
      {
        title: 'Qué son',
        text: 'Son naves o contenedores con muchos equipos minando al mismo tiempo. Al trabajar a gran escala, reparten mejor los costos de instalación, energía y mantenimiento.',
      },
      {
        title: 'Electricidad',
        text: 'Suele ser el mayor gasto de operación. Por eso las granjas se instalan donde la energía es barata o sobra, por ejemplo cerca de centrales hidroeléctricas.',
      },
      {
        title: 'Refrigeración',
        text: 'Casi toda la energía que consumen los equipos termina convertida en calor. Se enfrían con aire, con agua o sumergiéndolos en un líquido que no conduce la electricidad.',
      },
      {
        title: 'Pools',
        text: 'Granjas y mineros individuales suelen unir su potencia en un pool. Así cobran pagos más pequeños pero frecuentes, repartidos según lo que aporta cada uno.',
      },
    ],
  },
]
