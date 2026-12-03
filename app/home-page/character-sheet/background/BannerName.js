// The Depiction page's banner shows the character's name, in the same face
// and weight as the name on the stats page; "Depiction" until a name is set.
import React from 'react';
import { connect } from 'react-redux';
import { characterName } from '../../../dice/character';

const SIZE = 24;
// Names up to this many characters fit the ribbon at full size.
const FITS = 16;

const BannerName = ({ name }) => {
  const text = name && name !== 'Unnamed character' ? name : 'Depiction';
  const fontSize = text.length <= FITS ? SIZE : Math.round((SIZE * FITS) / text.length);
  return (
    <g>
      <text transform="rotate(1.9)" fontWeight={400} fontSize={fontSize} fontFamily="Scala Sans Offc">
        <tspan y={103} x={128}>
          {text}
        </tspan>
      </text>
    </g>
  );
};

export default connect(state => ({ name: characterName(state) }))(BannerName);
