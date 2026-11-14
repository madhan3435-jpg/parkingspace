import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { 
  Phone,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  Shield,
  CreditCard
} from "lucide-react";

interface OwnerVerificationProps {
  userId: string;
  phoneVerified: boolean;
  govtIdVerified: boolean;
  govtIdType: string | null;
  govtIdNumber: string | null;
  phone: string | null;
  onUpdate: () => void;
}

const GOVT_ID_TYPES = [
  { value: "aadhaar", label: "Aadhaar Card" },
  { value: "pan", label: "PAN Card" },
  { value: "driving_license", label: "Driving License" },
  { value: "voter_id", label: "Voter ID" },
  { value: "passport", label: "Passport" },
];

const OwnerVerification = ({
  userId,
  phoneVerified,
  govtIdVerified,
  govtIdType,
  govtIdNumber,
  phone,
  onUpdate,
}: OwnerVerificationProps) => {
  const { toast } = useToast();
  const [selectedIdType, setSelectedIdType] = useState(govtIdType || "");
  const [idNumber, setIdNumber] = useState(govtIdNumber || "");
  const [savingId, setSavingId] = useState(false);

  const handleSaveGovtId = async () => {
    if (!selectedIdType || !idNumber) {
      toast({
        title: "Missing Information",
        description: "Please select ID type and enter ID number",
        variant: "destructive",
      });
      return;
    }

    // Validate ID number based on type
    let isValid = true;
    let message = "";

    if (selectedIdType === "aadhaar" && !/^\d{12}$/.test(idNumber.replace(/\s/g, ""))) {
      isValid = false;
      message = "Aadhaar number must be 12 digits";
    } else if (selectedIdType === "pan" && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(idNumber.toUpperCase())) {
      isValid = false;
      message = "Invalid PAN format (e.g., ABCDE1234F)";
    }

    if (!isValid) {
      toast({
        title: "Invalid ID Number",
        description: message,
        variant: "destructive",
      });
      return;
    }

    setSavingId(true);

    const { error } = await supabase
      .from("profiles")
      .update({
        govt_id_type: selectedIdType,
        govt_id_number: idNumber.toUpperCase(),
        govt_id_verified: false, // Admin will verify
      })
      .eq("user_id", userId);

    if (error) {
      toast({
        title: "Error",
        description: "Failed to save government ID",
        variant: "destructive",
      });
    } else {
      toast({
        title: "ID Submitted!",
        description: "Your government ID has been submitted for verification.",
      });
      onUpdate();
    }

    setSavingId(false);
  };

  return (
    <div className="space-y-6">
      {/* Mobile number verification: not built yet, and we say so */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 bg-primary/10 rounded-lg flex items-center justify-center">
                <Phone className="h-5 w-5 text-primary" />
              </div>
              <div>
                <CardTitle className="text-lg">Mobile number verification</CardTitle>
                <CardDescription>A code by SMS to confirm your number</CardDescription>
              </div>
            </div>
            {phoneVerified ? (
              <Badge className="bg-success text-success-foreground">
                <CheckCircle2 className="h-3 w-3 mr-1" />
                Verified
              </Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground whitespace-nowrap">
                <Clock className="h-3 w-3 mr-1" />
                Coming soon
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {phoneVerified ? (
            <p className="text-sm text-muted-foreground">
              Your mobile number <strong>{phone}</strong> is verified.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              We don’t send codes by SMS yet. You can book and list a space without it.
              {phone ? <> Your saved number is <strong>{phone}</strong>.</> : null}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Government ID Verification */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 bg-primary/10 rounded-lg flex items-center justify-center">
                <CreditCard className="h-5 w-5 text-primary" />
              </div>
              <div>
                <CardTitle className="text-lg">Government ID</CardTitle>
                <CardDescription>Submit your government ID for verification</CardDescription>
              </div>
            </div>
            {govtIdVerified ? (
              <Badge className="bg-success text-success-foreground">
                <CheckCircle2 className="h-3 w-3 mr-1" />
                Verified
              </Badge>
            ) : govtIdType && govtIdNumber ? (
              <Badge className="bg-yellow-500 text-white">
                <Shield className="h-3 w-3 mr-1" />
                Pending Review
              </Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground">
                <XCircle className="h-3 w-3 mr-1" />
                Not Submitted
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {govtIdVerified ? (
            <p className="text-sm text-muted-foreground">
              Your government ID is verified. ✅
            </p>
          ) : govtIdType && govtIdNumber ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Your government ID has been submitted and is pending admin review. You cannot edit it once submitted.
              </p>
              <div className="p-3 bg-muted rounded-lg text-sm space-y-1">
                <p><span className="text-muted-foreground">ID Type:</span> {GOVT_ID_TYPES.find(t => t.value === govtIdType)?.label || govtIdType}</p>
                <p><span className="text-muted-foreground">Status:</span> <Badge className="bg-yellow-500 text-white text-xs">Pending Admin Approval</Badge></p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>ID Type</Label>
                <Select value={selectedIdType} onValueChange={setSelectedIdType}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select ID type" />
                  </SelectTrigger>
                  <SelectContent>
                    {GOVT_ID_TYPES.map((type) => (
                      <SelectItem key={type.value} value={type.value}>
                        {type.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              <div className="space-y-2">
                <Label>ID Number</Label>
                <Input
                  placeholder={
                    selectedIdType === "aadhaar" ? "XXXX XXXX XXXX" :
                    selectedIdType === "pan" ? "ABCDE1234F" :
                    "Enter ID number"
                  }
                  value={idNumber}
                  onChange={(e) => setIdNumber(e.target.value)}
                />
              </div>

              <Button 
                onClick={handleSaveGovtId} 
                disabled={savingId || !selectedIdType || !idNumber}
                className="w-full"
              >
                {savingId ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : null}
                Submit for Verification
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default OwnerVerification;
