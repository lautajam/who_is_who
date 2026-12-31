// Ideas para el modo Categorías: una por línea.
export const CATEGORIES = `
Pelo rosa
Rubios
Pelirrojos
Pelados
Tienen el pelo azul
Tienen el pelo blanco o canoso
Tienen el pelo largo
Tienen rulos
Usan flequillo
Tienen un peinado raro
Tienen barba
Tienen bigote
Usan anteojos
Tienen ojos claros
Tienen ojos rojos
Tienen cicatrices
Tienen tatuajes
Tienen orejas de animal
Tienen cola
Tienen alas
Tienen cuernos
Son verdes
Son amarillos
Son azules
Son peludos
Miden más de 1,85
Son muy petisos
Son gigantes
Son musculosos
Tienen una sonrisa inconfundible
Usan sombrero o gorra
Usan máscara o casco
Tienen capa
Usan guantes
Usan uniforme
Visten de rojo
Visten de negro
Andan sin remera seguido
Usan traje y corbata
Usan siempre la misma ropa
Usan joyas o accesorios llamativos
Usan corona
El más poderoso de su mundo
Tienen superpoderes
Vuelan
Se transforman
Controlan el fuego
Controlan el agua o el hielo
Usan electricidad
Tienen súper fuerza
Son súper rápidos
Leen la mente o mueven cosas sin tocarlas
Hacen magia
Son inmortales o casi
Se curan solos
Se hacen invisibles
Viajan en el tiempo o entre mundos
Pelean con espada
Usan armas de fuego
Pelean a las piñas
Usan arco y flecha
Saben artes marciales
Perdieron una pelea importante
Derrotaron a un dios o algo parecido
Villanos
Antihéroes
Héroes
Fueron villanos y se volvieron buenos
Fueron buenos y se volvieron malos
Traicionaron a alguien
Tienen un enemigo jurado
Buscan venganza
Quieren dominar el mundo
Salvaron el mundo
Son los protagonistas
Son el compañero del protagonista
Son el mentor de alguien
Son los inteligentes del grupo
Son los más tontos de su grupo
Son los graciosos del grupo
Son los serios y misteriosos
No son humanos
Son robots o cyborgs
Son fantasmas, demonios o monstruos
Son extraterrestres
Son animales que hablan
Son dioses o semidioses
Son mitad una cosa y mitad otra
Viven en el agua
Vienen del espacio o vivieron ahí
Son de la realeza
Son millonarios
Fueron pobres antes de la fama
Son científicos
Son médicos o enfermeros
Trabajan de policías o detectives
Son ladrones o piratas
Son militares o soldados
Son profesores o maestros
Son estudiantes
Cocinan
Tienen su propio negocio
Trabajaron de algo muy distinto antes
Fueron presos
Murieron
Murieron y volvieron
Perdieron a sus padres
Tienen hijos
Tienen un hermano famoso
Tienen un padre o madre famoso
Tienen una pareja famosa
Son solteros eternos
Tuvieron escándalos amorosos
Tienen un mejor amigo inseparable
Forman parte de un equipo o grupo
Trabajan mejor solos
Tienen una mascota
Son menores de edad
Son mayores de 60
Ya fallecieron en la vida real
Nacieron antes de 1970
Nacieron después del 2000
Nacieron en Argentina
Nacieron en Estados Unidos
Nacieron en Europa
Son latinos pero no argentinos
Son asiáticos o de una obra asiática
Cantan
Rapean
Tocan un instrumento
Bailan
Fueron parte de una banda
Tienen canciones en inglés
Hicieron un hit del verano
Actúan en películas de terror
Actúan en comedias
Actuaron en novelas argentinas
Salieron en películas de superhéroes
Trabajaron en Disney
Prestaron su voz a un dibujo
Ganaron un Oscar
Ganaron un Grammy
Conducen programas
Son periodistas
Son streamers o youtubers
Son más famosos por internet que por la tele
Se hicieron virales
Se hicieron meme
Fueron a la tele a pelearse
Participaron en un reality
Fueron cancelados alguna vez
Tienen un apodo más famoso que su nombre
Usan nombre artístico
Tienen una frase famosa
Ganaron un Mundial
Ganaron un Balón de Oro
Juegan con pelota
Son deportistas sin pelota
Ganaron una medalla olímpica
Jugaron en Boca
Jugaron en River
Manejan algo con ruedas
Fueron presidentes
Se metieron en política
Salieron en un videojuego
Son de Nintendo
Salieron en un anime
Salieron en Los Simpson
Son dibujos animados
Son de una película animada
Tienen su propio muñeco
Salieron antes en un libro o cómic
Tienen película con su nombre
Son de una saga con más de tres partes
Comen mucho
Lloran seguido
Se enojan fácil
Son insoportables
Son tiernos
Dan miedo
Hacen reír
Son vagos
Son egocéntricos
Son tímidos
Son muy valientes
Son cobardes
Mienten mucho
Dicen muchas malas palabras
Hablan raro o tienen una voz única
Casi no hablan
Tienen mala suerte
Les gusta la fiesta
Aman la plata
Serían un buen amigo
Serían un peligro como vecino
Sobrevivirían a un apocalipsis zombi
Ganarían una pelea contra un oso
Tienen pecas
Tienen los dientes llamativos
Usan vestido
Andan descalzos
Usan moño o vincha
Tienen una nariz inconfundible
Tienen una risa famosa
Crean inventos
Pelean con un arma rara
Tienen un punto débil famoso
Fueron entrenados por un maestro
Tienen identidad secreta
Perdieron la memoria alguna vez
Viven solos
Fueron adoptados
Se casaron más de una vez
Tienen un sueño que persiguen
Duermen mucho
Son celosos
Son muy competitivos
Son muy leales
Hicieron publicidades famosas
Escribieron un libro
Tienen una estatua o mural
`
  .trim()
  .split('\n');

export const PER_GAME = 25;

const shuffle = (list) => list.map((item) => [Math.random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item);

// Saca PER_GAME al azar de las que todavía no salieron; cuando se acaban, se vuelve a mezclar todo.
export function drawCategories(seen) {
  const used = new Set(seen);
  let fresh = shuffle(CATEGORIES.filter((c) => !used.has(c)));
  if (fresh.length < PER_GAME) {
    const drawn = fresh.concat(shuffle(CATEGORIES.filter((c) => !fresh.includes(c))).slice(0, PER_GAME - fresh.length));
    return { drawn, seen: drawn };
  }
  const drawn = fresh.slice(0, PER_GAME);
  return { drawn, seen: [...used, ...drawn] };
}
