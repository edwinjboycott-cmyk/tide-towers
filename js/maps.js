// Tide Towers maps: 24 x 12 tiles. Characters:
//  ~ sea (water source, follows the tide)   r river (water source, follows the river level)
//  1-5 land height (height in metres = digit * 0.5)   a-e house on land of height 1-5
(function (root) {
  const MAPS = [
    {
      name: 'Pelican Point', blurb: 'A beach town. The sea comes from the south.',
      sea: true, river: false,
      rows: [
        '444444433333333333444444',
        '44c443333333333333344c44',
        '433333322222222223333334',
        '33c33322b222b22222333c33',
        '333221112221111222112333',
        '31b11221112111b111221b13',
        '211111111111111111111112',
        '2b1111a111111a11111a11b2',
        '111111111111111111111111',
        '111111111111111111111111',
        '~~~~~~~~~~~~~~~~~~~~~~~~',
        '~~~~~~~~~~~~~~~~~~~~~~~~',
      ],
    },
    {
      name: 'Willow Creek', blurb: 'A creek through low streets. Rain pools in the dips.',
      sea: false, river: true,
      rows: [
        '3333b33333rr333333c33333',
        '33c3333332rr2333333333c3',
        '3333222222rr222222233333',
        '33b2221122rr2211222b2333',
        '3322211a12rr21a112223333',
        '33222111122rr221112c2233',
        '3b2221111122rr2111222b33',
        '332222a11112rr21a1122233',
        '33322211112rr22111222333',
        '3c3222222rr2222222223c33',
        '33333332rr22222332333333',
        '3333333rr333333333333333',
      ],
    },
    {
      name: 'Harbor Heights', blurb: 'Sea to the west AND a river from the north.',
      sea: true, river: true,
      rows: [
        '~~~1222333rr333344444d44',
        '~~~1122b33rr3333c3444444',
        '~~~11a2223rr223333334d44',
        '~~~~1122222rr22233c33444',
        '~~~~11a1b222rr2222233344',
        '~~~~~1111122rrr222b22334',
        '~~~~~~111a1122rr22222c34',
        '~~~~~~~1111112rr2a22b334',
        '~~~~~~11b11111rr11112333',
        '~~~~~~~1111a111rr111c233',
        '~~~~~~~~111111111rr11223',
        '~~~~~~~~~~1111111rr12233',
      ],
    },
  ];
  root.TT_MAPS = MAPS;
})(typeof window !== 'undefined' ? window : globalThis);
