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
  const [phoneNumber, setPhoneNumber] = useState(phone || "");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  
  const [selectedIdType, setSelectedIdType] = useState(govtIdType || "");
  const [idNumber, setIdNumber] = useState(govtIdNumber || "");
  const [savingId, setSavingId] = useState(false);

  const handleSendOtp = async () => {
    if (!phoneNumber || phoneNumber.length < 10) {
      toast({
        title: "Invalid Phone Number",
        description: "Please enter a valid phone number",
        variant: "destructive",
      });
      return;
    }

    setSendingOtp(true);

    // Generate a 6-digit OTP
    const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
    
    // Store OTP in database with expiry
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + 10);

    const { error } = await supabase.from("phone_verifications").insert({
      user_id: userId,
      phone: phoneNumber,
      otp_code: generatedOtp,
      expires_at: expiresAt.toISOString(),
    });

    if (error) {
      toast({
        title: "Error",
        description: "Failed to send OTP. Please try again.",
        variant: "destructive",
      });
    } else {
      // In production, you would send SMS via an SMS gateway
      // For now, we'll show the OTP in a toast (demo only)
      toast({
        title: "OTP Sent!",
        description: `Demo: Your OTP is ${generatedOtp}. In production, this would be sent via SMS.`,
      });
      setOtpSent(true);
    }

    setSendingOtp(false);
  };

  const handleVerifyOtp = async () => {
    if (!otp || otp.length !== 6) {
      toast({
        title: "Invalid OTP",
        description: "Please enter a valid 6-digit OTP",
        variant: "destructive",
      });
      return;
    }

    setVerifyingOtp(true);

    // Check OTP from database
    const { data: verificationData, error: verifyError } = await supabase
      .from("phone_verifications")
      .select("*")
      .eq("user_id", userId)
      .eq("phone", phoneNumber)
      .eq("otp_code", otp)
      .eq("verified", false)
      .gte("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (verifyError || !verificationData) {
      toast({
        title: "Invalid OTP",
        description: "The OTP is incorrect or has expired",
        variant: "destructive",
      });
      setVerifyingOtp(false);
      return;
    }

    // Mark verification as complete
    await supabase
      .from("phone_verifications")
      .update({ verified: true })
      .eq("id", verificationData.id);

    // Update profile with phone verified
    await supabase
      .from("profiles")
      .update({ 
        phone: phoneNumber,
        phone_verified: true 
      })
      .eq("user_id", userId);

    toast({
      title: "Phone Verified!",
      description: "Your phone number has been verified successfully.",
    });

    setOtpSent(false);
    setOtp("");
    onUpdate();
    setVerifyingOtp(false);
  };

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
      {/* Phone Verification */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 bg-primary/10 rounded-lg flex items-center justify-center">
                <Phone className="h-5 w-5 text-primary" />
              </div>
              <div>
                <CardTitle className="text-lg">Phone Verification</CardTitle>
                <CardDescription>Verify your phone number for notifications</CardDescription>
              </div>
            </div>
            {phoneVerified ? (
              <Badge className="bg-success text-success-foreground">
                <CheckCircle2 className="h-3 w-3 mr-1" />
                Verified
              </Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground">
                <XCircle className="h-3 w-3 mr-1" />
                Not Verified
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {phoneVerified ? (
            <p className="text-sm text-muted-foreground">
              Your phone number <strong>{phone}</strong> is verified.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex gap-2">
                <Input
                  placeholder="+91 98765 43210"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  disabled={otpSent}
                />
                <Button 
                  onClick={handleSendOtp} 
                  disabled={sendingOtp || otpSent}
                  variant={otpSent ? "outline" : "default"}
                >
                  {sendingOtp ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : otpSent ? (
                    "OTP Sent"
                  ) : (
                    "Send OTP"
                  )}
                </Button>
              </div>
              
              {otpSent && (
                <div className="flex gap-2">
                  <Input
                    placeholder="Enter 6-digit OTP"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    maxLength={6}
                  />
                  <Button onClick={handleVerifyOtp} disabled={verifyingOtp}>
                    {verifyingOtp ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      "Verify"
                    )}
                  </Button>
                </div>
              )}
            </div>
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
              Your {GOVT_ID_TYPES.find(t => t.value === govtIdType)?.label || "ID"} is verified.
            </p>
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

              {govtIdType && govtIdNumber && !govtIdVerified && (
                <p className="text-xs text-muted-foreground text-center">
                  Your {GOVT_ID_TYPES.find(t => t.value === govtIdType)?.label} ending in ...{govtIdNumber.slice(-4)} is pending admin review.
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default OwnerVerification;
