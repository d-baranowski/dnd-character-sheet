// The Depiction page's banner shows the character's name (shrinking long
// names to fit the ribbon); "Depiction" until a name is set.
import React from 'react';
import { connect } from 'react-redux';
import { characterName } from '../../../dice/character';

const BannerName = ({ name }) => {
  const text = name && name !== 'Unnamed character' ? name : 'Depiction';
  // The ribbon fits about ten characters at 30px.
  const fontSize = text.length <= 10 ? 30 : Math.max(15, Math.round((30 * 10) / text.length));
  return (
    <g>
      <text transform="rotate(1.9)" fontWeight={500} fontSize={fontSize} fontFamily="Scala Sans Offc">
        <tspan y={105 - (30 - fontSize) * 0.3} x={140}>
          {text}
        </tspan>
      </text>
    </g>
  );
};

export default connect(state => ({ name: characterName(state) }))(BannerName);
