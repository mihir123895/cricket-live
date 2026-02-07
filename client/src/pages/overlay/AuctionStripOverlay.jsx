import { useParams } from 'react-router-dom';
import AuctionStrip from '../../components/AuctionStrip';
import { useAuctionLive } from '../../hooks/useAuctionLive';
import { useEffect } from 'react';

export default function AuctionStripOverlay() {
  const { tournamentId } = useParams();
  const { auction } = useAuctionLive(tournamentId, true); // true = public overlay mode

  useEffect(() => {
    // Make body transparent for OBS
    document.body.style.background = 'transparent';
    document.body.style.margin = '0';
    document.body.style.padding = '0';
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.background = '';
      document.body.style.margin = '';
      document.body.style.padding = '';
      document.body.style.overflow = '';
    }; 
  }, []);

  if (!auction?.currentPlayer) {
    return (
      <div style={{ 
        position: 'fixed', 
        inset: 0, 
        background: 'transparent', 
        pointerEvents: 'none' 
      }} />
    );
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'transparent', pointerEvents: 'none' }}>
      <div style={{ position: 'fixed', bottom: 25, left: 30, right: 30, pointerEvents: 'auto' }}>
        <AuctionStrip
          bid={auction.currentPlayerEntry?.currentBid || auction.currentPlayer.basePrice}
          player={auction.currentPlayer}
          team={auction.currentPlayerEntry?.currentBidder}
          tournament={auction.tournament}
        />
      </div>
    </div>
  );
}
