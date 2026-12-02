import BoltIcon from "@mui/icons-material/Bolt";
import CardMembershipIcon from "@mui/icons-material/CardMembership";
import DiamondIcon from "@mui/icons-material/Diamond";
import EmojiEventsIcon from "@mui/icons-material/EmojiEvents";
import LoyaltyIcon from "@mui/icons-material/Loyalty";
import StarIcon from "@mui/icons-material/Star";
import VerifiedIcon from "@mui/icons-material/Verified";
import WorkspacePremiumIcon from "@mui/icons-material/WorkspacePremium";

/**
 * Renders the configured MUI icon for a membership plan's icon key.
 */
const MembershipPlanIcon = ({ icon = "crown", style, fontSize }) => {
  const props = { style, fontSize };
  switch (icon) {
    case "card_membership":
      return <CardMembershipIcon {...props} />;
    case "star":
      return <StarIcon {...props} />;
    case "diamond":
      return <DiamondIcon {...props} />;
    case "verified":
      return <VerifiedIcon {...props} />;
    case "loyalty":
      return <LoyaltyIcon {...props} />;
    case "award":
      return <EmojiEventsIcon {...props} />;
    case "bolt":
      return <BoltIcon {...props} />;
    case "crown":
    default:
      return <WorkspacePremiumIcon {...props} />;
  }
};

export default MembershipPlanIcon;