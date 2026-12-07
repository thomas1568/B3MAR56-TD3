import { CORTE_PHOTOS, CORTE_STOPS } from './corte.js?v=33';

const commons = (file, title, alt, sourceFile, author, version) => ({
  src: 'assets/photos/' + file + '.jpg', title, alt, author,
  source: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(sourceFile),
  license: 'CC BY-SA ' + version,
  licenseURL: 'https://creativecommons.org/licenses/by-sa/' + version + '/'
});

const aiacciuPhotos = [
  commons('aiacciu-port', 'Le port Tino Rossi', 'Les bateaux du port Tino Rossi, à Aiacciu', 'Ajaccio_Port_JPG1.jpg', 'Jean-Pol Grandmont', '3.0'),
  commons('aiacciu-cathedrale', 'La cathédrale', 'La façade de la cathédrale Notre-Dame-de-l’Assomption à Aiacciu', 'Ajaccio-Cathedrale.jpg', 'Pierre Bona', '3.0')
];
const bastiaPhotos = [
  commons('bastia-port', 'Le Vieux-Port', 'Les quais du Vieux-Port de Bastìa et les clochers de Saint-Jean-Baptiste', 'Vieux_Port.JPG', 'Polopolo', '3.0'),
  commons('bastia-jardin', 'Le jardin Romieu', 'Une vue du jardin Romieu à Bastìa', 'Jardin_Romieu_(Bastia)_(2).jpg', 'Gzen92', '4.0')
];

export const CITIES = [
  { id: 'corti', name: 'Corti', region: 'Centre Corse', theme: 'Entre pierre et montagne', minutes: 15,
    cover: 'assets/photos/corti-paysage.jpg', alt: 'La ville haute de Corti, sa citadelle et les crêtes boisées',
    panorama: { src: 'assets/photos/corti-ville-haute.jpg', alt: 'La citadelle de Corti et le clocher au-dessus des maisons de la ville haute, sous un ciel bleu' },
    description: 'Au pied de la citadelle, le campus Grimaldi raconte une autre histoire de Corti. Cinq repères à découvrir sur les traces de l’université corse.',
    stops: CORTE_STOPS.filter(stop => stop.available), photos: CORTE_PHOTOS },
  { id: 'aiacciu', name: 'Aiacciu', region: 'Corse-du-Sud', theme: 'Des quais à la vieille ville', minutes: 30,
    cover: 'assets/photos/aiacciu-paysage.jpg', alt: 'Les façades et le golfe d’Aiacciu à la tombée du jour',
    description: 'Commencez sur les quais du port Tino Rossi. En quelques rues, les mâts laissent place aux façades ocre de la vieille ville.',
    photos: aiacciuPhotos, stops: [
      { title: 'Le port Tino Rossi', coordinates: [8.74023,41.91832], photo: aiacciuPhotos[0], description: 'Depuis le quai, suivez du regard la ligne des mâts. Retournez-vous vers les façades pour repérer où la ville rejoint la mer.' },
      { title: 'La cathédrale Notre-Dame-de-l’Assomption', coordinates: [8.73727,41.91722], photo: aiacciuPhotos[1], description: 'Rejoignez la rue Forcioli Conti. Depuis la place, prenez le temps de regarder la façade ocre et le dessin de ses frontons.' }
    ] },
  { id: 'bastia', name: 'Bastìa', region: 'Haute-Corse', theme: 'Du Vieux-Port au jardin', minutes: 25,
    cover: 'assets/photos/bastia-paysage.jpg', alt: 'La citadelle de Bastìa au-dessus de la Méditerranée',
    description: 'Des reflets du Vieux-Port à l’ombre du jardin Romieu, cette balade change de point de vue sur les quais et la citadelle.',
    photos: bastiaPhotos, stops: [
      { title: 'Le Vieux-Port', coordinates: [9.45063,42.69503], photo: bastiaPhotos[0], description: 'Longez les quais et cherchez les deux clochers de Saint-Jean-Baptiste au-dessus des façades. Le bassin dessine un premier panorama de la ville.' },
      { title: 'Le jardin Romieu', coordinates: [9.45130,42.69410], photo: bastiaPhotos[1], description: 'Gagnez les escaliers du jardin depuis le quai sud. À la première ouverture entre les arbres, retournez-vous pour retrouver le port vu d’en haut.' }
    ] }
];

export const findCity = id => CITIES.find(city => city.id === id);
export const stopCount = city => city.stops.length + (city.stops.length === 1 ? ' étape' : ' étapes');
