// Sources for the methods and for the names in the equation library. checked: true means a matching record (title, authors and
// year) was found in OpenAlex on 2026-12-12 (research/references/rival_models.md); checked: false means the citation is the usual
// attribution, written from memory and not looked up. In neither case was the equation in library.js compared with the paper's
// text: the library holds textbook forms.

// papers: how many papers the entry cites; found: how many of them were matched (by default all or none, as `checked` says).
const R = (short, cite, checked, papers = 1, found = checked ? papers : 0) => ({ short, cite, checked, papers, found })

export const REFERENCES = {
  // methods
  marquardt1963: R('Marquardt 1963', 'Marquardt (1963), J. Soc. Ind. Appl. Math. 11:431, doi:10.1137/0111030', true),
  schwarz1978: R('Schwarz 1978', 'Schwarz (1978), Ann. Stat. 6:461, doi:10.1214/aos/1176344136', true),
  hurvich1989: R('Hurvich and Tsai 1989', 'Hurvich and Tsai (1989), Biometrika 76:297, doi:10.1093/biomet/76.2.297', true),
  kass1995: R('Kass and Raftery 1995', 'Kass and Raftery (1995), J. Am. Stat. Assoc. 90:773, doi:10.1080/01621459.1995.10476572', true),
  wald1940: R('Wald and Wolfowitz 1940', 'Wald and Wolfowitz (1940), Ann. Math. Stat. 11:147, doi:10.1214/aoms/1177731909', true),
  lindley1956: R('Lindley 1956', 'Lindley (1956), Ann. Math. Stat. 27:986, doi:10.1214/aoms/1177728069', true),
  box1967: R('Box and Hill 1967', 'Box and Hill (1967), Technometrics 9:57, doi:10.1080/00401706.1967.10490441', true),
  // equation library
  arrhenius1889: R('Arrhenius 1889', 'Arrhenius (1889), Z. Phys. Chem. 4:226', false),
  eyring1935: R('Eyring 1935', 'Eyring (1935), J. Chem. Phys. 3:107, doi:10.1063/1.1749604', true),
  vft: R('Vogel 1921; Fulcher 1925; Tammann and Hesse 1926', 'Vogel (1921), Phys. Z. 22:645; Fulcher (1925), J. Am. Ceram. Soc. 8:339; Tammann and Hesse (1926), Z. Anorg. Allg. Chem. 156:245 (Vogel checked, the other two not)', true, 3, 1),
  langmuir1918: R('Langmuir 1918', 'Langmuir (1918), J. Am. Chem. Soc. 40:1361, doi:10.1021/ja02242a004', true),
  freundlich1907: R('Freundlich 1907', 'Freundlich (1907), Z. Phys. Chem. 57:385', false),
  sips1948: R('Sips 1948', 'Sips (1948), J. Chem. Phys. 16:490, doi:10.1063/1.1746922', true),
  toth1971: R('Tóth 1971', 'Tóth (1971), Acta Chim. Acad. Sci. Hung. 69:311', true),
  redlich1959: R('Redlich and Peterson 1959', 'Redlich and Peterson (1959), J. Phys. Chem. 63:1024, doi:10.1021/j150576a611', true),
  temkin1940: R('Temkin and Pyzhev 1940', 'Temkin and Pyzhev (1940), Acta Physicochim. URSS 12:327', false),
  lagergren1898: R('Lagergren 1898', 'Lagergren (1898), K. Sven. Vetenskapsakad. Handl. 24(4):1', false),
  ho1999: R('Ho and McKay 1999', 'Ho and McKay (1999), Process Biochem. 34:451, doi:10.1016/S0032-9592(98)00112-5', true),
  avrami1939: R('Avrami 1939', 'Avrami (1939), J. Chem. Phys. 7:1103, doi:10.1063/1.1750380', true),
  kww1970: R('Williams and Watts 1970', 'Williams and Watts (1970), Trans. Faraday Soc. 66:80, doi:10.1039/tf9706600080', true),
  fox1956: R('Fox 1956', 'Fox (1956), Bull. Am. Phys. Soc. 1:123', false),
  gordon1952: R('Gordon and Taylor 1952', 'Gordon and Taylor (1952), J. Appl. Chem. 2:493, doi:10.1002/jctb.5010020901', true),
  kwei1984: R('Kwei 1984', 'Kwei (1984), J. Polym. Sci. Polym. Lett. Ed. 22:307, doi:10.1002/pol.1984.130220603', true),
  jenckel1953: R('Jenckel and Heusch 1953', 'Jenckel and Heusch (1953), Kolloid-Z. 130:89', false),
  ryshkewitch1953: R('Ryshkewitch 1953', 'Ryshkewitch (1953), J. Am. Ceram. Soc. 36:65, doi:10.1111/j.1151-2916.1953.tb12837.x', true),
  balshin1949: R('Balshin 1949', 'Balshin (1949), Dokl. Akad. Nauk SSSR 67:831', false),
  hasselman1969: R('Hasselman 1969', 'Hasselman (1969), J. Am. Ceram. Soc. 52:457, doi:10.1111/j.1151-2916.1969.tb11982.x', true),
  schiller1971: R('Schiller 1971', 'Schiller (1971), Cem. Concr. Res. 1:419, doi:10.1016/0008-8846(71)90035-4', true),
  abrams1918: R('Abrams 1918', 'Abrams (1918), Design of Concrete Mixtures, Lewis Institute Bulletin 1', false),
  bolomey1935: R('Bolomey 1935', 'Bolomey (1935), Travaux 19:228', false),
  feret1892: R('Féret 1892', 'Féret (1892), Ann. Ponts Chaussées 4:5', false),
  hallpetch: R('Hall 1951; Petch 1953', 'Hall (1951), Proc. Phys. Soc. B 64:747, doi:10.1088/0370-1301/64/9/303; Petch (1953), J. Iron Steel Inst. 174:25 (Hall checked, Petch not)', true, 2, 1),
  dunstan2014: R('Dunstan and Bushby 2014', 'Dunstan and Bushby (2014), Int. J. Plast. 53:56, doi:10.1016/j.ijplas.2013.07.004', true),
  ostwald1925: R('Ostwald 1925', 'Ostwald (1925), Kolloid-Z. 36:99', false),
  bingham1922: R('Bingham 1922', 'Bingham (1922), Fluidity and Plasticity, McGraw-Hill', false),
  herschel1926: R('Herschel and Bulkley 1926', 'Herschel and Bulkley (1926), Kolloid-Z. 39:291, doi:10.1007/BF01432034', true),
  casson1959: R('Casson 1959', 'Casson (1959), in Rheology of Disperse Systems (Pergamon), p. 84', false),
}

const METHOD_KEYS = ['marquardt1963', 'schwarz1978', 'hurvich1989', 'kass1995', 'wald1940', 'lindley1956', 'box1967']
const lawKeys = Object.keys(REFERENCES).filter((k) => !METHOD_KEYS.includes(k))
// Counted in papers, not in entries: the VFT entry cites three papers and the Hall-Petch entry two.
export const CHECKED = { found: lawKeys.reduce((a, k) => a + REFERENCES[k].found, 0), total: lawKeys.reduce((a, k) => a + REFERENCES[k].papers, 0) }

// What is known about the fitter. Both sentences are what the automated tests check (src/lib/rival/fit.test.mjs): the certified
// answers from both of NIST's starting points, and, with no starting values given, all 17 problems with three random seeds.
// Before the starting points followed the units of the data (DEC-049) the seventeenth, Eckerle4, was found with 3 of 10 seeds; after,
// with 10 of 10 (one run each, not part of the tests). An earlier sentence ("22 of all 27 NIST problems") is withdrawn (LES-028).
export const FITTER_NOTE = 'It reproduces the certified answers of the 17 NIST reference problems bundled with its tests from both of NIST’s starting points, each tried together with the several hundred random starting points it always screens. '
  + 'Given no starting values, as on this page, it reaches the certified answer in all 17 with each random seed tested (three in the tests; ten in one further run).'
