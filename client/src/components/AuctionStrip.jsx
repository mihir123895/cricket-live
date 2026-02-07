import { motion, AnimatePresence } from 'framer-motion';
import { useEffect, useState } from 'react';

export default function AuctionStrip({ bid, player, team, tournament }) {
  const [animatedBid, setAnimatedBid] = useState(bid);

  useEffect(() => setAnimatedBid(bid), [bid]);

  return (
    <div className="auction-strip-card">
      <motion.div
        className="auction-strip"
        initial={{ y: 120, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
      >
        {/* PLAYER PHOTO */}
        <img className="player-photo" src={player?.photo || '/player.png'} alt={player?.name || 'player'} />

        {/* PLAYER INFO */}
        <div className="player-info">
          <h2>{player?.name || 'PLAYER NAME'}</h2>
          <span>{player?.age ? `${player.age} YEARS` : '— YEARS'}</span>
        </div>

        {/* TOURNAMENT LOGO */}
        <div className="tournament-logo">
          <img src={tournament?.logo || '/tournament.png'} alt={tournament?.name || 'tournament'} />
        </div>

        {/* PRICE INFO */}
        <div className="price-info">
          <p>BASE PRICE : {player?.basePrice ? `${Math.round(player.basePrice/100000)} LAKH` : '—'}</p>

          <AnimatePresence mode="wait">
            <motion.h3
              key={animatedBid}
              initial={{ y: -20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 20, opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              {animatedBid ? `${Math.round(animatedBid/100000)} LAKH` : '—'}
            </motion.h3>
          </AnimatePresence>
        </div>

        {/* TEAM NAME */}
        <div className="team-name">
          {team?.name || 'UNASSIGNED'}
        </div>

        {/* TEAM LOGO */}
        <img className="team-logo" src={team?.logo || '/team.png'} alt={team?.name || 'team'} />
      </motion.div>
    </div>
  );
}
